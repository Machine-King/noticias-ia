/** Endpoint cron de Vercel para enviar el digest semanal por email.
 *
 * Configuración:
 * - vercel.json define el schedule (lunes 09:00 UTC).
 * - Vercel auto-añade un header Authorization: Bearer ${CRON_SECRET}.
 *   El endpoint lo exige obligatoriamente — sin él, cualquiera con la URL
 *   podría dispararlo.
 *
 * Variables de entorno necesarias:
 * - SUPABASE_SERVICE_KEY (server-side, no expuesta al cliente)
 * - RESEND_API_KEY
 * - DIGEST_FROM_EMAIL (ej: "Noticias IA <hola@tudominio.com>")
 * - CRON_SECRET (obligatorio)
 */

import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";

import {
  CATEGORIA_LABEL,
  type Categoria,
  type Resumen,
} from "@/lib/supabase";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

export const maxDuration = 60;

type SubscriberRow = { email: string; unsubscribe_token: string | null };

export async function GET(req: Request) {
  // Auth obligatoria: Vercel Cron envía Authorization: Bearer ${CRON_SECRET}.
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("CRON_SECRET no configurada — endpoint inseguro, abortando");
    return Response.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!serviceKey) {
    return Response.json({ error: "SUPABASE_SERVICE_KEY missing" }, { status: 500 });
  }
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.DIGEST_FROM_EMAIL;
  if (!resendKey || !fromEmail) {
    return Response.json({ error: "RESEND/from missing" }, { status: 500 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // Top items de la última semana. Primero intentamos solo "clean"
  // (needs_review=false). Si no hay suficientes (ej. una semana floja
  // donde el LLM marcó todo como dudoso), caemos a incluir items con
  // review marcados para no enviar un email vacío.
  const sinceIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const MIN_ITEMS = 3;

  const { data: cleanRaw } = await admin
    .from("resumenes")
    .select("*")
    .gte("published_at", sinceIso)
    .eq("needs_review", false)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(80);

  let items = collapseClusters((cleanRaw ?? []) as Resumen[]).slice(0, 10);
  let usedFallback = false;

  if (items.length < MIN_ITEMS) {
    console.warn(
      `Solo ${items.length} items clean esta semana, fallback a incluir needs_review=true`
    );
    const { data: anyRaw } = await admin
      .from("resumenes")
      .select("*")
      .gte("published_at", sinceIso)
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(80);
    items = collapseClusters((anyRaw ?? []) as Resumen[]).slice(0, 10);
    usedFallback = true;
  }

  if (items.length === 0) {
    return Response.json({ ok: true, sent: 0, reason: "no items" });
  }

  // Suscriptores confirmados, con su token de unsubscribe único.
  const { data: subs } = await admin
    .from("subscribers")
    .select("email, unsubscribe_token")
    .eq("confirmed", true);

  const subscribers = (subs ?? []) as SubscriberRow[];
  if (subscribers.length === 0) {
    return Response.json({ ok: true, sent: 0, reason: "no subscribers" });
  }

  const subject = `Noticias IA · ${items.length} historias destacadas de la semana`;
  const resend = new Resend(resendKey);

  // Resend acepta hasta 100 emails por batch.send. Construimos uno por
  // suscriptor (cada uno con su unsubscribe_token único) y los troceamos.
  const BATCH_SIZE = 100;
  const validSubs = subscribers.filter((s) => s.email);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < validSubs.length; i += BATCH_SIZE) {
    const chunk = validSubs.slice(i, i + BATCH_SIZE);
    const payload = chunk.map((sub) => {
      const unsubUrl = sub.unsubscribe_token
        ? `${SITE_URL}/api/unsubscribe?token=${sub.unsubscribe_token}`
        : `${SITE_URL}/suscribirse`;
      return {
        from: fromEmail,
        to: sub.email,
        subject,
        html: renderEmail(items, unsubUrl, usedFallback),
        headers: {
          "List-Unsubscribe": `<${unsubUrl}>`,
          // Solo con token: /suscribirse no puede dar de baja por POST.
          ...(sub.unsubscribe_token && {
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          }),
        },
      };
    });

    try {
      const { data, error } = await resend.batch.send(payload);
      if (error) {
        console.error("Resend batch error:", error);
        failed += chunk.length;
      } else {
        // batch.send devuelve { data: { data: [{id}, ...] } }
        // El array interno tiene un id por email aceptado.
        const accepted = data?.data?.length ?? chunk.length;
        sent += accepted;
      }
    } catch (err) {
      console.error("Resend batch exception:", err);
      failed += chunk.length;
    }
  }

  return Response.json({ ok: true, sent, failed, usedFallback });
}

function collapseClusters(rows: Resumen[]): Resumen[] {
  const seen = new Set<number>();
  const out: Resumen[] = [];
  for (const r of rows) {
    if (r.cluster_id == null) {
      out.push(r);
      continue;
    }
    if (seen.has(r.cluster_id)) continue;
    seen.add(r.cluster_id);
    out.push(r);
  }
  return out;
}

function renderEmail(
  items: Resumen[],
  unsubUrl: string,
  fallbackUsed: boolean
): string {
  const rows = items
    .map((it) => {
      const url = `${SITE_URL}/noticia/${it.id}`;
      const cat = it.categoria
        ? `<span style="display:inline-block;padding:2px 8px;border-radius:9999px;background:#312e81;color:#fff;font-size:11px;margin-right:6px">${
            CATEGORIA_LABEL[it.categoria as Categoria]
          }</span>`
        : "";
      return `
        <tr>
          <td style="padding:16px 0;border-bottom:1px solid #1f1f24">
            <div style="font-size:12px;color:#9ca3af;margin-bottom:4px">${cat}${
              it.fuente ?? ""
            }</div>
            <div style="font-size:18px;font-weight:600;line-height:1.3;margin-bottom:6px">
              <a href="${url}" style="color:#fff;text-decoration:none">${escape(
                it.titulo
              )}</a>
            </div>
            <div style="font-size:14px;color:#cbd5e1;line-height:1.5">${escape(
              it.resumen
            )}</div>
          </td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0a0a0b;color:#e5e7eb;font-family:system-ui,Segoe UI,Roboto,sans-serif">
  <table align="center" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;padding:32px 16px">
    <tr><td>
      <h1 style="font-size:24px;margin:0 0 8px">Noticias IA · Semana</h1>
      <p style="color:#9ca3af;margin:0 0 24px">${items.length} historias seleccionadas, ya resumidas y categorizadas.</p>
      ${
        fallbackUsed
          ? `<div style="margin:0 0 24px;padding:12px 16px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.4);border-radius:8px;color:#fcd34d;font-size:13px;line-height:1.5">
        ⚠ Esta semana incluimos algunos resúmenes pendientes de revisión manual. Verifica con la fuente original antes de citar datos concretos.
      </div>`
          : ""
      }
    </td></tr>
    ${rows}
    <tr><td style="padding:24px 0 8px;text-align:center;color:#9ca3af;font-size:12px">
      <a href="${SITE_URL}" style="color:#7c5cff">Ver más en la web</a>
    </td></tr>
    <tr><td style="padding:8px 0;text-align:center;color:#6b7280;font-size:11px;line-height:1.6;border-top:1px solid #1f1f24;margin-top:8px">
      Recibes esto porque te suscribiste en <a href="${SITE_URL}" style="color:#9ca3af">noticias-ia</a>.<br>
      <a href="${unsubUrl}" style="color:#9ca3af">Darse de baja</a> ·
      <a href="${SITE_URL}/suscribirse" style="color:#9ca3af">Gestionar suscripción</a>
    </td></tr>
  </table>
</body></html>`;
}

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
