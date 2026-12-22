export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="mb-2 text-5xl font-bold tracking-tight text-fg-strong">
        404
      </h1>
      <p className="mb-8 text-muted-fg">
        No hemos encontrado lo que buscabas.
      </p>
      <a
        href="/"
        className="inline-flex rounded-lg bg-fg-strong px-5 py-2.5 text-sm font-medium text-bg transition hover:bg-fg-strong/90"
      >
        Volver al inicio
      </a>
    </div>
  );
}
