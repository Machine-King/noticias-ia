/** Petición a la API de Buttondown, que guarda la lista de la newsletter, envía
 *  los correos y se ocupa de la confirmación y de la baja. Si falla, `code` dice
 *  por qué: https://docs.buttondown.com/api-error-codes */
export async function buttondown(
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: object,
  headers?: Record<string, string>
) {
  try {
    const res = await fetch(`https://api.buttondown.com/v1${path}`, {
      method,
      headers: {
        Authorization: `Token ${process.env.BUTTONDOWN_API_KEY}`,
        "Content-Type": "application/json",
        "X-API-Version": "2026-11-10",
        ...headers,
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data, code: String(data?.code ?? res.status) };
  } catch (err) {
    return { ok: false, data: null, code: `sin respuesta (${err})` };
  }
}
