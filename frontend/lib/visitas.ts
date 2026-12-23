const KEY = "noticias-ia.visita";
const PAUSA = 30 * 60 * 1000;

/** Hasta dónde se mira atrás para contar lo nuevo. Tras más días sin entrar,
 *  casi todo lo es. */
export const MARGEN = 4 * 24 * 3600 * 1000;

/** Cuándo se abrió la lista por última vez en la visita anterior, o null si no
 *  hubo o fue hace demasiado. Una visita acaba tras media hora sin abrirla: si
 *  contara cada carga, al volver de una noticia ya no quedaría nada nuevo. */
export function visitaAnterior(): number | null {
  try {
    const { ultima, anterior = null } = JSON.parse(
      window.localStorage.getItem(KEY) ?? "{}"
    );
    const ahora = Date.now();
    const antes = ultima && ahora - ultima > PAUSA ? ultima : anterior;
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ ultima: ahora, anterior: antes })
    );
    return antes && ahora - antes < MARGEN ? antes : null;
  } catch {
    // storage deshabilitado; la lista se ve igual, sin contar lo nuevo
    return null;
  }
}

export type Novedades = {
  /** Historias que han entrado desde la visita anterior. */
  nuevas: number;
  /** Cuántas hay en la lista antes de lo que ya estaba. */
  corte: number;
};

/** Dónde acaba lo nuevo, con la hora a la que entró cada historia, en el orden
 *  de la lista. Es el punto que deja menos historias en el lado equivocado: la
 *  última nueva no sirve, porque un medio recién añadido trae noticias de hace
 *  días. Si solo han entrado de esas, null. */
export function compararVisita(
  entradas: number[],
  anterior: number
): Novedades | null {
  let nuevas = 0;
  let ventaja = 0;
  let max = 0;
  let mejor: Novedades = { nuevas: 0, corte: 0 };
  entradas.forEach((entrada, i) => {
    const esNueva = entrada > anterior;
    if (esNueva) nuevas++;
    ventaja += esNueva ? 1 : -1;
    if (ventaja >= max) {
      max = ventaja;
      mejor = { nuevas, corte: i + 1 };
    }
  });
  return nuevas > 0 && mejor.nuevas === 0 ? null : mejor;
}
