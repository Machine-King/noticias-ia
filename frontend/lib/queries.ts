import { unstable_cache } from "next/cache";
import { cache } from "react";

import { supabase, type Categoria, type Resumen } from "./supabase";

export type Filters = {
  tipo?: "noticia" | "video";
  fuente?: string;
  categoria?: Categoria;
  q?: string;
  page?: number;
  pageSize?: number;
  /** Si true, agrupa items con el mismo cluster_id (mostrando solo el más reciente). */
  groupClusters?: boolean;
};

/** Filtros que también acepta la búsqueda semántica. */
export type SemanticFilters = Pick<Filters, "tipo" | "fuente" | "categoria">;

export type FetchResult = {
  rows: Resumen[];
  count: number;
};

export async function fetchResumenes(filters: Filters = {}): Promise<FetchResult> {
  const pageSize = filters.pageSize ?? 24;
  const page = filters.page ?? 1;
  const term = filters.q?.trim().replace(/[%_]/g, "");

  // Cuando agrupamos clusters, llamamos a la RPC que hace DISTINCT ON
  // en SQL y devuelve total_count tras el agrupamiento. Antes hacíamos
  // collapseClusters en JS y el count quedaba desincronizado.
  if (filters.groupClusters) {
    const { data, error } = await supabase.rpc("fetch_resumenes_grouped", {
      p_tipo: filters.tipo ?? null,
      p_fuente: filters.fuente ?? null,
      p_categoria: filters.categoria ?? null,
      p_q: term || null,
      p_limit: pageSize,
      p_offset: (page - 1) * pageSize,
    });
    if (error) throw error;
    const rows = (data ?? []) as Array<Resumen & { total_count: number }>;
    const count = rows[0]?.total_count ?? 0;
    // Eliminamos total_count de cada fila antes de devolver.
    const cleanRows = rows.map(({ total_count: _total_count, ...rest }) => rest as Resumen);
    return { rows: cleanRows, count };
  }

  // Sin agrupamiento: query directo con count estimated.
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("resumenes")
    .select("*", { count: "estimated" })
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (filters.tipo) query = query.eq("tipo", filters.tipo);
  if (filters.fuente) query = query.eq("fuente", filters.fuente);
  if (filters.categoria) query = query.eq("categoria", filters.categoria);
  if (term) {
    query = query.or(`titulo.ilike.%${term}%,resumen.ilike.%${term}%`);
  }

  const { data, count, error } = await query.range(from, to);
  if (error) throw error;
  return { rows: (data ?? []) as Resumen[], count: count ?? 0 };
}

/** Devuelve solo el primer item de cada cluster (el más reciente, por orden previo). */
export function collapseClusters(rows: Resumen[]): Resumen[] {
  const seen = new Set<number>();
  const out: Resumen[] = [];
  for (const row of rows) {
    if (row.cluster_id == null) {
      out.push(row);
      continue;
    }
    if (seen.has(row.cluster_id)) continue;
    seen.add(row.cluster_id);
    out.push(row);
  }
  return out;
}

/** Medios que cubren cada historia, por cluster_id. Va aparte de la lista para
 *  contarlos todos: al filtrar por una fuente, la lista solo trae esa. */
export async function fetchFuentesPorHistoria(
  rows: Resumen[]
): Promise<Map<number, string[]>> {
  const porHistoria = new Map<number, string[]>();
  const ids = rows.flatMap((row) => row.cluster_id ?? []);
  if (ids.length === 0) return porHistoria;

  const { data, error } = await supabase
    .from("resumenes")
    .select("cluster_id, fuente")
    .in("cluster_id", ids)
    .not("fuente", "is", null)
    .order("published_at", { ascending: false, nullsFirst: false });
  if (error) {
    // Es un dato añadido: sin él, la lista se sigue pudiendo leer.
    console.error("No se pudieron leer las fuentes de cada historia:", error);
    return porHistoria;
  }
  for (const { cluster_id, fuente } of data) {
    const fuentes = porHistoria.get(cluster_id) ?? [];
    if (!fuentes.includes(fuente)) {
      porHistoria.set(cluster_id, [...fuentes, fuente]);
    }
  }
  return porHistoria;
}

// React.cache deduplica las llamadas con los mismos argumentos en una
// sola request. La página /noticia/[id] llama a fetchResumen tanto en
// generateMetadata como en el render principal: sin cache son 2 queries
// idénticas a Supabase, con cache es 1.
export const fetchClusterMembers = cache(
  async (clusterId: number): Promise<Resumen[]> => {
    const { data, error } = await supabase
      .from("resumenes")
      .select("*")
      .eq("cluster_id", clusterId)
      .order("published_at", { ascending: false, nullsFirst: false });
    if (error) return [];
    return (data ?? []) as Resumen[];
  }
);

export const fetchResumen = cache(
  async (id: number): Promise<Resumen | null> => {
    const { data, error } = await supabase
      .from("resumenes")
      .select("*")
      .eq("id", id)
      .single();
    if (error) return null;
    return data as Resumen;
  }
);

// Cacheamos las fuentes 1 hora: cambian raramente (al editar sources.py)
// y traer toda la columna en cada render de la home era O(N) en filas.
const readFuentes = unstable_cache(
  async (): Promise<string[]> => {
    const set = new Set<string>();
    // Supabase recorta cada respuesta (1000 filas por defecto) sin avisar:
    // pedimos páginas hasta que llegue una vacía.
    for (let from = 0; ; ) {
      const { data, error } = await supabase
        .from("resumenes")
        .select("fuente")
        .not("fuente", "is", null)
        .order("id")
        .range(from, from + 999);
      // Lanzamos en vez de devolver []: así Next no cachea el fallo y sigue
      // sirviendo la lista anterior.
      if (error) throw error;
      if (data.length === 0) break;
      for (const row of data) {
        if (row.fuente) set.add(row.fuente as string);
      }
      from += data.length;
    }
    return Array.from(set).sort();
  },
  ["fuentes-list"],
  { revalidate: 3600 }
);

/** Fuentes para el filtro. Si no se pueden leer, la web sigue sin la lista. */
export async function fetchFuentes(): Promise<string[]> {
  try {
    return await readFuentes();
  } catch (err) {
    console.error("No se pudo leer la lista de fuentes:", err);
    return [];
  }
}

/** Busca por similitud semántica vía RPC pgvector.
 *  El embedding se calcula en una API route porque pesa cargar el modelo. */
export async function searchSemantic(
  embedding: number[],
  matchCount = 24,
  filters: SemanticFilters = {}
): Promise<Resumen[]> {
  const { data, error } = await supabase.rpc("match_resumenes", {
    query_embedding: embedding,
    match_count: matchCount,
    similarity_min: 0.4,
    // Un filtro sin valor es undefined y no viaja en el JSON.
    p_tipo: filters.tipo,
    p_fuente: filters.fuente,
    p_categoria: filters.categoria,
  });
  if (error) {
    // Sin este log, una función sin actualizar en Supabase parecería
    // una búsqueda sin resultados.
    console.error("match_resumenes falló:", error);
    return [];
  }
  return (data ?? []) as Resumen[];
}
