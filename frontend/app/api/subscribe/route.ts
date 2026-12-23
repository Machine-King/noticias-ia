import { buttondown } from "@/lib/buttondown";
import { RESPONSABLE } from "@/lib/site";

const NO_DISPONIBLE =
  "La newsletter no está disponible en este momento. Vuelve más tarde.";
const NO_VALIDO = "Ese correo no parece válido. Revisa que esté bien escrito.";

// Los símbolos que admite Buttondown. Otros, como «&», los rechaza con un error
// que parecería un fallo del servicio.
const CORREO = /^[a-z0-9.'_%+\-!]+@[a-z0-9.-]+\.[a-z]{2,}$/;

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
  if (email.length > 254 || !CORREO.test(email)) {
    return Response.json({ error: NO_VALIDO }, { status: 400 });
  }

  if (!process.env.BUTTONDOWN_API_KEY) {
    console.error("BUTTONDOWN_API_KEY no configurada: no se admiten altas");
    return Response.json({ error: NO_DISPONIBLE }, { status: 503 });
  }

  const suscriptor = `/subscribers/${encodeURIComponent(email)}`;
  const datos = {
    email_address: email,
    // Su filtro contra altas falsas mira la IP. Sin la del visitante vería
    // siempre la de Vercel y podría bloquear a gente de verdad.
    ip_address: req.headers.get("x-forwarded-for")?.split(",")[0].trim(),
  };

  // Al crear el alta, Buttondown envía él mismo el correo de confirmación.
  let alta = await buttondown("POST", "/subscribers", datos);

  if (alta.code.endsWith("already_exists")) {
    const { data } = await buttondown("GET", suscriptor);
    if (data?.type === "regular") {
      // Se responde igual que a un alta nueva: si no, cualquiera podría
      // averiguar quién está suscrito probando correos.
      return Response.json({ ok: true });
    }
    if (data?.type === "unactivated") {
      // No llegó a confirmar: puede que el primer correo se perdiera.
      alta = await buttondown("POST", `${suscriptor}/send-reminder`);
    }
    if (data?.type === "unsubscribed") {
      // Vuelve después de darse de baja: tiene que confirmar otra vez.
      alta = await buttondown(
        "POST",
        "/subscribers",
        { ...datos, type: "unactivated" },
        { "X-Buttondown-Collision-Behavior": "add" }
      );
    }
  }

  if (alta.ok) {
    return Response.json({ ok: true });
  }
  if (alta.code === "email_invalid") {
    return Response.json({ error: NO_VALIDO }, { status: 400 });
  }

  console.error("Buttondown ha rechazado un alta:", alta.code);
  // Bloqueado por su filtro, rebotado o marcado como spam: esperar no lo arregla.
  if (/blocked|suppressed|spammy|already_exists/.test(alta.code)) {
    return Response.json(
      {
        error: `No hemos podido apuntar este correo. Prueba con otro o escribe a ${RESPONSABLE.email}.`,
      },
      { status: 400 }
    );
  }
  return Response.json({ error: NO_DISPONIBLE }, { status: 503 });
}
