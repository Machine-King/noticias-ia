/** Endpoint cron de Vercel para enviar el digest semanal por email.
 *
 * Configuración:
 * - vercel.json define el schedule (lunes 09:00 UTC).
 * - Vercel auto-añade un header Authorization: Bearer ${CRON_SECRET}.
 *   El endpoint lo exige obligatoriamente — sin él, cualquiera con la URL
 *   podría dispararlo.
 *
 * Variables de entorno necesarias:
 * - BUTTONDOWN_API_KEY (tiene los suscriptores y envía el correo)
 * - CRON_SECRET (obligatorio)
 */

import { buttondown } from "@/lib/buttondown";
import { CATEGORIA_LABEL, nombreFuente } from "@/lib/noticias";
import { fetchDestacadas, type Destacada } from "@/lib/queries";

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
  if (!process.env.BUTTONDOWN_API_KEY) {
    return Response.json({ error: "BUTTONDOWN_API_KEY missing" }, { status: 500 });
  }

  // La misma selección que se enseña de muestra en /suscribirse.
  const historias = await fetchDestacadas();
  if (historias.length === 0) {
    return Response.json({ ok: true, sent: 0, reason: "no items" });
  }

  const envio = await buttondown(
    "POST",
    "/emails",
    {
      subject: `Noticias IA · ${historias.length} historias destacadas de la semana`,
      body: renderEmail(historias),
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
  return Response.json({ ok: true, items: historias.length });
}

/** Solo el contenido: el diseño, la versión en texto y el enlace de baja los pone
 *  Buttondown. */
function renderEmail(historias: Destacada[]): string {
  const noticias = historias.map(({ item, fuentes }) => {
    const origen = [
      item.fuente && nombreFuente(item.fuente),
      item.categoria && CATEGORIA_LABEL[item.categoria],
      fuentes > 1 && `${fuentes} fuentes`,
    ].filter(Boolean);
    return `
<h2><a href="${SITE_URL}/noticia/${item.id}">${escape(item.titulo)}</a></h2>
<p><em>${escape(origen.join(" · "))}</em></p>
<p>${escape(item.resumen)}</p>`;
  });

  // Solo llevan aviso si esa semana casi no hay resúmenes sin él.
  const conAviso = historias.some(({ item }) => item.needs_review);

  return `<!-- buttondown-editor-mode: fancy --><p>Las ${historias.length} historias que más medios han contado esta semana, con resúmenes generados con IA.</p>${
    conAviso
      ? "\n<p><strong>La IA ha deducido parte de algunos resúmenes.</strong> Antes de citarlos, compruébalos en la fuente original.</p>"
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
