import type { Metadata } from "next";

import { Filters } from "@/components/Filters";
import { NewsCard } from "@/components/NewsCard";
import { Pagination } from "@/components/Pagination";
import {
  collapseClusters,
  fetchFuentes,
  fetchFuentesPorHistoria,
  fetchResumenes,
} from "@/lib/queries";
import { searchSemanticServer } from "@/lib/semantic";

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
  if (q && rows.length === 0 && page === 1) {
    const sem = await searchSemanticServer(q, pageSize, {
      tipo,
      fuente,
      categoria,
    });
    semantic = collapseClusters(sem);
    semanticUsed = semantic.length > 0;
  }

  const display = semanticUsed ? semantic : rows;
  const fuentesPorHistoria = await fetchFuentesPorHistoria(display);

  let estado: string;
  if (semanticUsed) {
    estado = `Sin coincidencias exactas para “${q}”. Esto es lo más parecido por tema.`;
  } else if (count === 0 && page > 1) {
    estado = "No hay más resultados.";
  } else {
    const unidad = q ? "resultado" : tipo ?? "historia";
    estado = `${count} ${unidad}${count === 1 ? "" : "s"}`;
    if (q) estado += ` para “${q}”`;
  }

  return (
    <>
      <section className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-fg-strong sm:text-3xl">
          Lo último en IA generativa
        </h1>
        <p className="text-sm text-muted-fg">
          Resúmenes automáticos de noticias y videos de las principales
          fuentes, agrupados por historia.
        </p>
      </section>

      <Filters
        fuentes={fuentes}
        active={{ tipo, fuente, categoria, q }}
        estado={estado}
      >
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
          <ul role="list" className="border-b border-border">
            {display.map((item, idx) => (
              <NewsCard
                key={item.id}
                item={item}
                fuentes={
                  item.cluster_id == null
                    ? undefined
                    : fuentesPorHistoria.get(item.cluster_id)
                }
                // Las primeras se ven al abrir; el resto carga lazy.
                priority={idx < 5}
              />
            ))}
          </ul>
        )}

        {!semanticUsed && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={count}
            searchParams={searchParams}
          />
        )}
      </Filters>
    </>
  );
}
