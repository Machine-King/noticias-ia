import type { Metadata } from "next";

export const metadata: Metadata = { title: "Esta página ya no está" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center sm:py-24">
      <h1 className="mb-3 text-balance text-3xl font-bold tracking-tight text-fg-strong">
        Esta página ya no está
      </h1>
      <p className="mb-8 text-pretty text-fg-soft">
        Puede que la dirección tenga una errata o que hayamos quitado la noticia.
        Búscala por su título:
      </p>
      <form action="/" role="search" className="flex gap-2">
        <input
          name="q"
          required
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Buscar noticias y videos"
          placeholder="Buscar noticias y videos..."
          className="h-11 min-w-0 flex-1 rounded-lg border border-field bg-bg px-4 text-base text-fg-strong placeholder:text-muted-fg sm:text-sm"
        />
        <button className="btn btn-primary">Buscar</button>
      </form>
      <a href="/" className="link mt-6 inline-flex min-h-11 items-center text-sm text-fg-soft">
        Ver lo último
      </a>
    </div>
  );
}
