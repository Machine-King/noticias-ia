import type { ReactNode } from "react";

/** Etiqueta amarilla: por qué fijarse en una historia. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="whitespace-nowrap rounded bg-primary-soft px-1.5 py-0.5 text-xs font-semibold text-primary-fg">
      {children}
    </span>
  );
}
