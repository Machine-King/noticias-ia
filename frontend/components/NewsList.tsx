"use client";

import { useMemo } from "react";

import { LeadStory } from "@/components/LeadStory";
import { NewsCard } from "@/components/NewsCard";
import { Shortcuts } from "@/components/Shortcuts";
import { patronBusqueda } from "@/lib/busqueda";
import { POR_PAGINA, type Cobertura, type Resumen } from "@/lib/noticias";
import { useNovedades } from "@/lib/useNovedades";

export type Destacada = {
  item: Resumen;
  otras?: Cobertura[];
};

export type Noticia = Destacada & {
  /** Lleva la marca «Útil». */
  util?: boolean;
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
  destacadas,
  dias,
  q,
  page,
  entradas,
}: {
  lead?: Destacada;
  /** Las útiles que van tras la principal. */
  destacadas: Destacada[];
  dias: Dia[];
  q?: string;
  page: number;
  /** Cuándo entró cada historia reciente, en el orden de la lista. */
  entradas: number[] | null;
}) {
  const pattern = useMemo(() => patronBusqueda(q), [q]);
  const novedades = useNovedades(entradas);
  const filas = dias.flatMap((d) => d.noticias);
  const primeras = [...destacadas, ...filas].slice(0, 5);
  // Con la que empieza lo que ya estaba en la visita anterior. En las páginas
  // siguientes no se marca: ya ha quedado atrás.
  const primeraVista =
    novedades?.nuevas && novedades.corte >= (page - 1) * POR_PAGINA
      ? filas.find((n) => n.puesto >= novedades.corte)
      : undefined;

  return (
    <>
      <Shortcuts />
      {destacadas.length > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pb-2.5">
          <h2 className="text-xl font-bold tracking-tight text-fg-strong">
            Lo más útil para trabajar con IA
          </h2>
          <p className="text-sm text-muted-fg">
            De los dos últimos días.{" "}
            <a href="/como-funciona#utiles" className="link text-fg-soft">
              Cómo se elige
            </a>
          </p>
        </div>
      )}
      {lead && (
        <LeadStory
          item={lead.item}
          otras={lead.otras}
          heading={destacadas.length > 0 ? "h3" : "h2"}
        />
      )}
      {destacadas.length > 0 && (
        <ul role="list" className="border-b border-border">
          {destacadas.map((destacada) => (
            <NewsCard
              key={destacada.item.id}
              item={destacada.item}
              otras={destacada.otras}
              pattern={null}
              priority={primeras.includes(destacada)}
            />
          ))}
        </ul>
      )}
      {dias.map(({ rotulo, noticias }, i) => (
        <section key={rotulo ?? ""}>
          {rotulo && (
            <h2
              className={`pb-3 text-xl font-bold tracking-tight text-fg-strong ${
                i === 0 && !lead && destacadas.length === 0 ? "" : "pt-10 sm:pt-12"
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
                util={noticia.util}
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
