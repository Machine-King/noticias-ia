import { useEffect, useState } from "react";

import { isRead } from "./readState";

/** Si la noticia ya se ha abierto en este navegador. */
export function useIsRead(id: number): boolean {
  const [read, setRead] = useState(false);

  useEffect(() => {
    const sync = () => setRead(isRead(id));
    sync();
    // Al volver de la ficha, el navegador puede restaurar la lista tal como
    // estaba, sin montar de nuevo la noticia.
    window.addEventListener("pageshow", sync);
    return () => window.removeEventListener("pageshow", sync);
  }, [id]);

  return read;
}
