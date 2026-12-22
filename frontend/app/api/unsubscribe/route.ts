import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

/** Borra al suscriptor dueño del token. `error` es la respuesta 500 si algo
 *  falla; `found`, si el token existía. */
async function unsubscribe(
  token: string
): Promise<{ error: Response } | { error: null; found: boolean }> {
  if (!SUPABASE_SERVICE_KEY) {
    return {
      error: new Response("SUPABASE_SERVICE_KEY missing", { status: 500 }),
    };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });

  // RGPD: borramos la fila completa, no marcamos un flag.
  const { data, error } = await supabase
    .from("subscribers")
    .delete()
    .eq("unsubscribe_token", token)
    .select("id");
  if (error) {
    console.error("Unsubscribe delete failed:", error);
    return { error: new Response("Error al darse de baja", { status: 500 }) };
  }

  return { error: null, found: data.length > 0 };
}

/** Enlace «Darse de baja» del correo. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return redirect("/suscribirse?status=invalid");

  const result = await unsubscribe(token);
  if (result.error) return result.error;

  return redirect(
    result.found
      ? "/suscribirse?status=unsubscribed"
      : "/suscribirse?status=unsubscribe_invalid"
  );
}

/** Baja con un clic (RFC 8058): el botón de Gmail, Yahoo, etc. hace POST a la
 *  URL de List-Unsubscribe y no sigue redirecciones. */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return new Response("Falta el token", { status: 400 });

  const result = await unsubscribe(token);
  if (result.error) return result.error;

  // También 200 si el token ya no existe: el correo repite la petición si
  // duda, y esa persona ya está fuera de la lista.
  return new Response("Baja completada");
}
