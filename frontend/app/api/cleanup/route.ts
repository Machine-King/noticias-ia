/** Cron diario de Vercel: borra del todo a quien lleva un mes sin confirmar el alta
 *  o dado de baja, como dice /privacidad.
 *
 *  La limpieza automática de Buttondown (Settings → Subscribing) no sirve y tiene
 *  que seguir apagada: guarda una ficha oculta con los datos, y a quien quita ella
 *  ya no se le puede encontrar desde aquí. */

import { buttondown } from "@/lib/buttondown";

const MES = 30 * 24 * 3600 * 1000;

type Suscriptor = {
  id: string;
  type: string;
  creation_date: string;
  unsubscription_date: string | null;
  transitions: { date: string }[];
};

export const maxDuration = 60;

export async function GET(req: Request) {
  // Solo la manda el cron de Vercel: sin ella, podría lanzarlo cualquiera.
  const auth = req.headers.get("authorization");
  const secreto = process.env.CRON_SECRET;
  if (!secreto || auth !== `Bearer ${secreto}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const limite = Date.now() - MES;
  const caducados: string[] = [];
  for (const type of ["unactivated", "unsubscribed"]) {
    for (let page = 1, quedan = true; quedan; page++) {
      const { ok, data, code } = await buttondown(
        "GET",
        `/subscribers?type=${type}&page=${page}`
      );
      if (!ok) {
        console.error("Buttondown no ha dado la lista:", code);
        return Response.json({ ok: false, error: code }, { status: 502 });
      }
      for (const s of data.results as Suscriptor[]) {
        // El tipo se vuelve a mirar porque esto no se puede deshacer: si Buttondown
        // no hiciera caso al filtro, vendrían también los que siguen suscritos.
        if (s.type === type && ultimoCambio(s) < limite) caducados.push(s.id);
      }
      quedan = Boolean(data.next);
    }
  }

  let borrados = 0;
  for (const id of caducados) {
    const { ok, code } = await buttondown("DELETE", `/subscribers/${id}`);
    if (ok) borrados++;
    else console.error("Buttondown no ha borrado a un suscriptor:", code);
  }

  // Con error si queda alguno, para que se vea en Vercel. Se reintenta mañana.
  const pendientes = caducados.length - borrados;
  return Response.json(
    { ok: pendientes === 0, borrados, pendientes },
    { status: pendientes === 0 ? 200 : 502 }
  );
}

/** Cuándo pasó a estar como está. No basta la fecha del alta: quien se dio de baja
 *  y vuelve a apuntarse conserva la primera, y se le borraría sin poder confirmar. */
function ultimoCambio(s: Suscriptor): number {
  const fechas = [
    s.creation_date,
    s.unsubscription_date ?? s.creation_date,
    ...s.transitions.map((t) => t.date),
  ];
  return Math.max(...fechas.map((f) => Date.parse(f)));
}
