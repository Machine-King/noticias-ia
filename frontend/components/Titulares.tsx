import type { ReactNode } from "react";

import { Highlight } from "@/components/Highlight";
import { formatRelativeDate } from "@/lib/format";
import { nombreFuente, type Cobertura } from "@/lib/noticias";

/** Cómo titulan los demás medios una misma historia. Va sobre el amarillo de la
 *  web, que marca las historias que cuentan varios medios. */
export function Titulares({
  otras,
  breve = false,
  children,
}: {
  otras: Cobertura[];
  /** En la portada: en columnas y, en el móvil, solo los dos primeros. */
  breve?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl bg-primary-soft px-4 py-4 text-primary-fg sm:px-6 sm:py-5">
      {children}
      <ul
        role="list"
        className={`mt-3 grid gap-x-8 gap-y-3 sm:mt-4 sm:gap-y-5 ${
          breve ? "sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]" : ""
        }`}
      >
        {otras.map((o, i) => (
          <li key={o.id} className={breve && i > 1 ? "max-sm:hidden" : ""}>
            <a
              href={`/noticia/${o.id}`}
              className="group block min-h-11 rounded-sm focus-visible:outline-primary-fg sm:min-h-0"
            >
              <span className="block text-[0.8125rem] leading-5 text-primary-fg/75">
                {nombreFuente(o.fuente)} ·{" "}
                <time dateTime={o.published_at} suppressHydrationWarning>
                  {formatRelativeDate(o.published_at)}
                </time>
              </span>
              <span
                className={`text-pretty text-[0.9375rem] font-semibold leading-snug underline-offset-2 group-hover:underline ${
                  breve ? "line-clamp-3" : "block"
                }`}
              >
                <Highlight text={o.titulo} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
