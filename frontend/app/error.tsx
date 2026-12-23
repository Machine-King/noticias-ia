"use client";

import { useEffect, useState } from "react";

import { RESPONSABLE } from "@/lib/site";

export default function ErrorPage({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    console.error("App error:", error);
    document.title = "No ha cargado · Noticias IA";
  }, [error]);

  // No usamos el reset() de Next: vuelve a pintar la respuesta que ya falló,
  // sin pedir nada al servidor.
  function retry() {
    setRetrying(true);
    window.location.reload();
  }

  return (
    <div className="mx-auto max-w-md py-16 text-center sm:py-24">
      <h1 className="mb-3 text-balance text-3xl font-bold tracking-tight text-fg-strong">
        No hemos podido cargar esta página
      </h1>
      <p className="mb-8 text-pretty text-fg-soft">
        El fallo es nuestro y suele ser pasajero. Prueba otra vez en un momento.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button onClick={retry} className="btn btn-primary">
          {retrying ? "Reintentando…" : "Reintentar"}
        </button>
        <a href="/" className="btn btn-secondary">
          Ver lo último
        </a>
      </div>
      {error.digest && (
        <p className="mt-8 text-sm text-muted-fg">
          Si sigue igual,{" "}
          <a
            href={`mailto:${RESPONSABLE.email}?subject=Error%20${error.digest}`}
            className="link text-fg-soft"
          >
            avísanos
          </a>{" "}
          con este código: {error.digest}
        </p>
      )}
    </div>
  );
}
