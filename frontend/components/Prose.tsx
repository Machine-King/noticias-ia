import type { ReactNode } from "react";

/** Piezas de las páginas de texto: /como-funciona y /privacidad. */

export function Prose({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-[62ch] text-pretty leading-relaxed text-fg">
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-fg-strong sm:text-4xl">
        {titulo}
      </h1>
      {children}
    </article>
  );
}

export function Apartado({
  id,
  titulo,
  children,
}: {
  /** Para enlazar a este apartado desde otra página. */
  id?: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-9 scroll-mt-24 space-y-3">
      <h2 className="text-lg font-bold tracking-tight text-fg-strong">{titulo}</h2>
      {children}
    </section>
  );
}

export function Enlace({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} className="link">
      {children}
    </a>
  );
}
