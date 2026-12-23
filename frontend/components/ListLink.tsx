"use client";

import {
  createContext,
  useContext,
  type MouseEvent,
  type ReactNode,
} from "react";

/** Lo ofrece Filters, que envuelve la lista: abre otra vista de ella con la
 *  misma señal de carga que los filtros. Sin dirección, vuelve a pedir esta. */
export const ListNavigation = createContext<(href?: string) => void>(() => {});

/** Enlace a otra vista de la lista: otra página, o la misma sin un filtro. */
export function ListLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const navigate = useContext(ListNavigation);

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    // Con una tecla pulsada se abre otra pestaña: que siga el href.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  }

  return (
    <a href={href} onClick={handleClick} className={className}>
      {children}
    </a>
  );
}

export function RetryButton() {
  const navigate = useContext(ListNavigation);
  return (
    <button onClick={() => navigate()} className="btn btn-primary">
      Reintentar
    </button>
  );
}
