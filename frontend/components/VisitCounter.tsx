"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** Contador de visitas de Vercel. No recibe lo que se busca, como dice
 *  /privacidad: va en la dirección de la página, que es lo que se le envía. */
export function VisitCounter() {
  return <Analytics beforeSend={sinBusqueda} />;
}

function sinBusqueda(visita: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(visita.url);
  url.searchParams.delete("q");
  return { ...visita, url: url.href };
}
