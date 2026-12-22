import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const DIGEST_FROM_EMAIL = process.env.DIGEST_FROM_EMAIL;
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

export async function POST(req: Request) {
  let body: { email?: string; website?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  // Honeypot: bots rellenan campos hidden, humanos no. Devolvemos OK
  // silencioso para que el bot no detecte que su request fue rechazada.
  if (body.website) {
    return Response.json({ ok: true });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Email no válido" }, { status: 400 });
  }

  if (!SUPABASE_SERVICE_KEY) {
    return Response.json(
      { error: "SUPABASE_SERVICE_KEY no configurada" },
      { status: 500 }
    );
  }

  // Si la newsletter no está configurada del lado del servidor (sin Resend
  // ni from email), rechazamos el alta en lugar de dejar suscriptores en
  // limbo. Sin email de confirmación nunca podrán verificar.
  if (!RESEND_API_KEY || !DIGEST_FROM_EMAIL) {
    return Response.json(
      {
        error:
          "La newsletter no está disponible en este momento. Vuelve más tarde.",
        code: "newsletter_not_configured",
      },
      { status: 503 }
    );
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });

  // Si ya existe, hay 2 casos:
  //   - confirmado → "already"
  //   - no confirmado → re-enviamos el email (puede que el primero se
  //     perdiera, o que el subscriber quedara huérfano por un timeout
  //     de la Vercel function entre insert y send).
  const { data: existing } = await supabase
    .from("subscribers")
    .select("id, confirmed, confirm_token, unsubscribe_token")
    .eq("email", email)
    .maybeSingle();

  let confirmToken: string;
  let unsubscribeToken: string;
  let isResend = false;

  if (existing && existing.confirmed) {
    return Response.json({
      ok: true,
      already: true,
      confirmed: true,
    });
  }

  if (existing && !existing.confirmed) {
    // Re-usamos los tokens existentes (o regeneramos si por alguna razón faltaran).
    confirmToken = existing.confirm_token ?? randomUUID();
    unsubscribeToken = existing.unsubscribe_token ?? randomUUID();
    if (!existing.confirm_token || !existing.unsubscribe_token) {
      await supabase
        .from("subscribers")
        .update({ confirm_token: confirmToken, unsubscribe_token: unsubscribeToken })
        .eq("id", existing.id);
    }
    isResend = true;
  } else {
    confirmToken = randomUUID();
    unsubscribeToken = randomUUID();
    const { error: insertErr } = await supabase
      .from("subscribers")
      .insert({
        email,
        confirm_token: confirmToken,
        unsubscribe_token: unsubscribeToken,
      });
    if (insertErr) {
      console.error("Insert subscriber failed:", insertErr);
      return Response.json({ error: "Error al suscribir" }, { status: 500 });
    }
  }

  // Resend ya está validado más arriba. Enviamos el email de confirmación.
  try {
    const { Resend } = await import("resend");
    const resend = new Resend(RESEND_API_KEY);
    const confirmUrl = `${SITE_URL}/api/confirm?token=${confirmToken}`;
    const unsubUrl = `${SITE_URL}/api/unsubscribe?token=${unsubscribeToken}`;
    await resend.emails.send({
      from: DIGEST_FROM_EMAIL,
      to: email,
      subject: "Confirma tu suscripción a Noticias IA",
      html: renderConfirmEmail(confirmUrl, unsubUrl),
    });
  } catch (err) {
    console.error("Resend confirm email failed:", err);
    // Si el email falla en un alta nueva, borramos el subscriber para que
    // pueda reintentar limpiamente. Si era un re-envío, dejamos el row
    // para que el siguiente intento vuelva por la rama de re-envío.
    if (!isResend) {
      await supabase.from("subscribers").delete().eq("email", email);
    }
    return Response.json(
      { error: "No se pudo enviar el email de confirmación" },
      { status: 500 }
    );
  }

  return Response.json({ ok: true, emailSent: true, resent: isResend });
}

function renderConfirmEmail(confirmUrl: string, unsubUrl: string): string {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0a0a0b;color:#e5e7eb;font-family:system-ui,Segoe UI,Roboto,sans-serif">
  <table align="center" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;padding:48px 24px">
    <tr><td>
      <h1 style="font-size:22px;margin:0 0 16px">Confirma tu suscripción</h1>
      <p style="color:#cbd5e1;line-height:1.6;margin:0 0 24px">
        Si tú pediste suscribirte a la newsletter de <b>Noticias IA</b>,
        confirma tu email haciendo click en el botón. Si no, ignora este
        mensaje.
      </p>
      <p style="margin:0 0 32px">
        <a href="${confirmUrl}" style="display:inline-block;padding:14px 24px;background:#7c5cff;color:#fff;text-decoration:none;border-radius:8px;font-weight:500">
          Confirmar suscripción
        </a>
      </p>
      <p style="color:#9ca3af;font-size:13px;line-height:1.5;margin:0 0 16px">
        Si el botón no funciona, copia esta URL en tu navegador:<br>
        <span style="word-break:break-all">${confirmUrl}</span>
      </p>
      <p style="color:#9ca3af;font-size:11px;line-height:1.5;margin:24px 0 0;border-top:1px solid #1f1f24;padding-top:16px">
        ¿No quieres recibir nada más? <a href="${unsubUrl}" style="color:#9ca3af">Darte de baja</a>.
      </p>
    </td></tr>
  </table>
</body></html>`;
}
