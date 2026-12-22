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
 * - BUTTONDOWN_API_KEY (tiene los suscriptores y envía el correo)
 * - CRON_SECRET (obligatorio)
 */

import { createClient } from "@supabase/supabase-js";

import { buttondown } from "@/lib/buttondown";
import {
  CATEGORIA_LABEL,
  type Categoria,
  type Resumen,
} from "@/lib/supabase";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

export const maxDuration = 60;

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
  if (!process.env.BUTTONDOWN_API_KEY) {
    return Response.json({ error: "BUTTONDOWN_API_KEY missing" }, { status: 500 });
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

  const envio = await buttondown(
    "POST",
    "/emails",
    {
      subject: `Noticias IA · ${items.length} historias destacadas de la semana`,
      body: renderEmail(items, usedFallback),
      status: "about_to_send",
      // Un boletín por día: si el cron se repite, Buttondown rechaza el segundo
      // porque este nombre ya está usado.
      slug: `semana-${new Date().toISOString().slice(0, 10)}`,
    },
    // Sin esta cabecera no deja enviar por primera vez desde la API.
    { "X-Buttondown-Live-Dangerously": "true" }
  );

  // Respondemos con error para que se vea en los logs de Vercel y en el envío
  // manual de GitHub Actions.
  if (!envio.ok) {
    console.error("Buttondown no ha enviado el digest:", envio.code, envio.data?.detail);
    return Response.json({ ok: false, error: envio.code }, { status: 502 });
  }
  return Response.json({ ok: true, items: items.length, usedFallback });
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

/** Solo el contenido: el diseño, la versión en texto y el enlace de baja los pone
 *  Buttondown. */
function renderEmail(items: Resumen[], fallbackUsed: boolean): string {
  const noticias = items.map((it) => {
    const origen = [
      it.fuente,
      it.categoria && CATEGORIA_LABEL[it.categoria as Categoria],
    ].filter(Boolean);
    return `
<h2><a href="${SITE_URL}/noticia/${it.id}">${escape(it.titulo)}</a></h2>
<p><em>${escape(origen.join(" · "))}</em></p>
<p>${escape(it.resumen)}</p>`;
  });

  return `<!-- buttondown-editor-mode: fancy --><p>${items.length} historias de esta semana, con resúmenes generados con IA.</p>${
    fallbackUsed
      ? "\n<p><strong>Algunos resúmenes están pendientes de revisión.</strong> Comprueba los datos en la fuente original antes de citarlos.</p>"
      : ""
  }${noticias.join("")}
<p><a href="${SITE_URL}">Ver más noticias</a></p>`;
}

/** Las llaves también: Buttondown leería {{ }} y {% %} como código de plantilla. */
function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/{/g, "&#123;");
}
