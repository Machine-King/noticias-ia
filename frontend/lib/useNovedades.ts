import { useEffect, useMemo, useState } from "react";

import { compararVisita, visitaAnterior, type Novedades } from "./visitas";

// Al cambiar de filtro, la línea del recuento se monta de nuevo: así no empieza
// sin saber cuándo fue la visita.
let recordada: number | null = null;

/** Lo nuevo de la lista desde la visita anterior, que solo sabe este navegador.
 *  null si no se puede decir. */
export function useNovedades(entradas: number[] | null): Novedades | null {
  const [anterior, setAnterior] = useState(recordada);

  // Con cada lista se apunta también que la visita sigue.
  useEffect(() => {
    recordada = visitaAnterior();
    setAnterior(recordada);
  }, [entradas]);

  return useMemo(
    () => (entradas && anterior ? compararVisita(entradas, anterior) : null),
    [entradas, anterior]
  );
}
