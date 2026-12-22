"use client";

import { useEffect, useState, type MouseEvent } from "react";

/** «← Volver» de la ficha: regresa a la página anterior tal como estaba
 *  (filtros, página y posición). Si se llega desde fuera del sitio no hay
 *  adónde volver, así que lleva al inicio y lo dice. */
export function BackLink() {
  // undefined hasta saber de dónde viene la visita; null si es de fuera.
  const [previous, setPrevious] = useState<string | null>();

  useEffect(() => {
    const ref = document.referrer;
    setPrevious(ref.startsWith(`${window.location.origin}/`) ? ref : null);
  }, []);

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!previous) return;
    // Con una tecla pulsada se abre otra pestaña: que siga el href.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    // Ficha abierta en pestaña nueva: sin historial, también sirve el href.
    if (window.history.length <= 1) return;
    e.preventDefault();
    window.history.back();
  }

  return (
    <a
      href={previous ?? "/"}
      onClick={handleClick}
      className="mb-6 inline-flex items-center gap-1 text-sm text-muted-fg hover:text-fg-strong"
    >
      ← {previous === null ? "Volver al inicio" : "Volver"}
    </a>
  );
}
