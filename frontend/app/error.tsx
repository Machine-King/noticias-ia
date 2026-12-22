"use client";

import { useEffect, useState } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    console.error("App error:", error);
  }, [error]);

  // No usamos el reset() de Next: vuelve a pintar la respuesta que ya falló,
  // sin pedir nada al servidor. La recarga, además, reaplica el tema oscuro.
  function retry() {
    setRetrying(true);
    window.location.reload();
  }

  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="mb-2 text-3xl font-bold tracking-tight text-fg-strong">
        Ha pasado algo
      </h1>
      <p className="mb-8 text-muted-fg">
        Hemos tenido un error cargando esta sección. Si el problema persiste,
        prueba de nuevo en unos minutos.
      </p>
      <div className="flex justify-center gap-3">
        <button
          onClick={retry}
          className="rounded-lg bg-fg-strong px-5 py-2.5 text-sm font-medium text-bg transition hover:bg-fg-strong/90"
        >
          {retrying ? "Reintentando…" : "Reintentar"}
        </button>
        <a
          href="/"
          className="rounded-lg border border-border bg-bg px-5 py-2.5 text-sm font-medium text-fg-soft hover:border-muted-fg/30 hover:bg-muted"
        >
          Volver al inicio
        </a>
      </div>
      {error.digest && (
        <p className="mt-6 font-mono text-xs text-muted-fg">
          Error ref: {error.digest}
        </p>
      )}
    </div>
  );
}
