"use client";

import { useMemo } from "react";

import { LeadStory } from "@/components/LeadStory";
import { NewsCard } from "@/components/NewsCard";
import { Shortcuts } from "@/components/Shortcuts";
import { patronBusqueda } from "@/lib/busqueda";
import { POR_PAGINA, type Cobertura, type Resumen } from "@/lib/noticias";
import { useNovedades } from "@/lib/useNovedades";

export type Noticia = {
  item: Resumen;
  otras?: Cobertura[];
  /** Su puesto en la lista completa, desde 0. */
  puesto: number;
};

export type Dia = {
  /** Sin rótulo cuando la lista no va por días. */
  rotulo?: string;
  noticias: Noticia[];
};

export function NewsList({
  lead,
  dias,
  q,
  page,
  entradas,
}: {
  lead?: Required<Noticia>;
  dias: Dia[];
  q?: string;
  page: number;
  /** Cuándo entró cada historia reciente, en el orden de la lista. */
  entradas: number[] | null;
}) {
  const pattern = useMemo(() => patronBusqueda(q), [q]);
  const novedades = useNovedades(entradas);
  const filas = dias.flatMap((d) => d.noticias);
  const primeras = filas.slice(0, 5);
  // Con la que empieza lo que ya estaba en la visita anterior. En las páginas
  // siguientes no se marca: ya ha quedado atrás.
  const primeraVista =
    novedades?.nuevas && novedades.corte >= (page - 1) * POR_PAGINA
      ? filas.find((n) => n.puesto >= novedades.corte)
      : undefined;

  return (
    <>
      <Shortcuts />
      {lead && <LeadStory item={lead.item} otras={lead.otras} />}
      {dias.map(({ rotulo, noticias }, i) => (
        <section key={rotulo ?? ""}>
          {rotulo && (
            <h2
              className={`pb-2.5 text-lg font-bold tracking-tight text-fg-strong ${
                i === 0 && !lead ? "" : "pt-8"
              }`}
            >
              {rotulo}
            </h2>
          )}
          <ul role="list" className="border-b border-border">
            {noticias.map((noticia) => (
              <NewsCard
                key={noticia.item.id}
                item={noticia.item}
                otras={noticia.otras}
                heading={rotulo ? "h3" : "h2"}
                pattern={pattern}
                marca={
                  noticia === primeraVista
                    ? "Hasta aquí, lo nuevo desde tu última visita"
                    : undefined
                }
                // Las primeras se ven al abrir; el resto carga lazy.
                priority={primeras.includes(noticia)}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
