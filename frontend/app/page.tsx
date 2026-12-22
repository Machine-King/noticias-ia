import type { Metadata } from "next";

import { Filters } from "@/components/Filters";
import { NewsCard } from "@/components/NewsCard";
import { Pagination } from "@/components/Pagination";
import { fetchFuentes, fetchResumenes } from "@/lib/queries";
import { searchSemanticServer } from "@/lib/semantic";
import { collapseClusters } from "@/lib/queries";

export const revalidate = 300;

type SearchParams = {
  tipo?: string;
  fuente?: string;
  categoria?: string;
  q?: string;
  page?: string;
};

const VALID_CATEGORIAS = new Set([
  "producto",
  "investigacion",
  "regulacion",
  "negocios",
  "tutorial",
  "opinion",
]);

export function generateMetadata({
  searchParams: { page, ...filtros },
}: {
  searchParams: SearchParams;
}): Metadata {
  // Las páginas 2, 3… traen otras noticias: sin canonical, cada una cuenta por
  // sí misma. Los filtros y las búsquedas son vistas de la portada.
  if (Number(page) > 1 && Object.keys(filtros).length === 0) return {};
  return { alternates: { canonical: "/" } };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const tipo =
    searchParams.tipo === "video" || searchParams.tipo === "noticia"
      ? searchParams.tipo
      : undefined;
  const fuente = searchParams.fuente || undefined;
  const categoria =
    searchParams.categoria && VALID_CATEGORIAS.has(searchParams.categoria)
      ? (searchParams.categoria as
          | "producto"
          | "investigacion"
          | "regulacion"
          | "negocios"
          | "tutorial"
          | "opinion")
      : undefined;
  const q = searchParams.q || undefined;
  const page = Math.max(1, parseInt(searchParams.page ?? "1", 10) || 1);
  const pageSize = 24;

  const [{ rows, count }, fuentes] = await Promise.all([
    fetchResumenes({
      tipo,
      fuente,
      categoria,
      q,
      page,
      pageSize,
      groupClusters: true,
    }),
    fetchFuentes(),
  ]);

  // Si la búsqueda textual no devuelve nada, hacemos fallback semántico.
  let semantic: typeof rows = [];
  let semanticUsed = false;
  if (q && rows.length === 0) {
    const sem = await searchSemanticServer(q, pageSize, {
      tipo,
      fuente,
      categoria,
    });
    semantic = collapseClusters(sem);
    semanticUsed = semantic.length > 0;
  }

  const display = semanticUsed ? semantic : rows;

  return (
    <>
      <section className="mb-10">
        <h1 className="text-4xl font-bold tracking-tight text-fg-strong sm:text-5xl">
          Lo último en{" "}
          <span className="bg-gradient-to-r from-primary to-orange-500 bg-clip-text text-transparent">
            IA generativa
          </span>
        </h1>
        <p className="mt-3 max-w-2xl text-base text-muted-fg">
          Resúmenes automáticos de noticias y videos de las principales
          fuentes. Categorizado, agrupado por historia y con búsqueda
          semántica.
        </p>
      </section>

      <Filters
        fuentes={fuentes}
        active={{ tipo, fuente, categoria, q }}
      />

      {semanticUsed && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10 px-4 py-2 text-sm text-blue-800 dark:text-blue-300">
          Sin coincidencias literales para <b>“{q}”</b>. Mostrando resultados por
          similitud semántica.
        </div>
      )}

      {display.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted p-12 text-center text-fg-soft">
          {q && (tipo || fuente || categoria) ? (
            <>
              No hay resultados para <b>“{q}”</b> con estos filtros.{" "}
              <a
                href={`/?q=${encodeURIComponent(q)}`}
                className="font-medium text-fg-strong underline underline-offset-2"
              >
                Buscar en todo
              </a>
            </>
          ) : (
            "No hay resultados."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {display.map((item, idx) => (
            // priority en las primeras 3 cards (above-the-fold) para
            // mejorar LCP. El resto carga lazy.
            <NewsCard key={item.id} item={item} priority={idx < 3} />
          ))}
        </div>
      )}

      {!semanticUsed && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={count}
          searchParams={searchParams}
        />
      )}
    </>
  );
}
