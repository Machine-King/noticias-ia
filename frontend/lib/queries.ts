import { unstable_cache } from "next/cache";
import { cache } from "react";

import { limpiarBusqueda } from "./busqueda";
import type { Cobertura, Filtros, Resumen } from "./noticias";
import type { Fila } from "./opciones";
import { supabase } from "./supabase";
import { MARGEN } from "./visitas";

const DAY = 24 * 3600 * 1000;

// Un grupo puede juntar textos de meses distintos sobre un mismo tema. Solo
// cuentan la misma historia los publicados con una semana de margen, como
// WINDOW en backend/dedup.py.
const MISMA_HISTORIA = 7 * DAY;

export type Filters = Filtros & {
  page?: number;
  pageSize?: number;
};

/** Filtros que también acepta la búsqueda semántica. */
export type SemanticFilters = Pick<Filtros, "tipo" | "fuente" | "categoria">;

export type FetchResult = {
  rows: Resumen[];
  count: number;
};

// Lo que más puede servir a quien trabaja con IA, según backend/judge.py. Sin la
// opinión: de lo que se votó a mano para ese control, es lo que menos servía. En la
// lista, la misma regla es p_util (schema.sql).
const SOLO_UTILES = "and(utilidad.eq.util,categoria.neq.opinion)";

/** Una página de la lista, con solo lo más reciente de cada historia. */
export async function fetchResumenes(filters: Filters = {}): Promise<FetchResult> {
  const pageSize = filters.pageSize ?? 24;
  const page = filters.page ?? 1;

  // La RPC agrupa en SQL y devuelve total_count tras el agrupamiento. Agrupar
  // en JS dejaba el total desincronizado con lo que se ve.
  const { data, error } = await supabase.rpc("fetch_resumenes_grouped", {
    p_tipo: filters.tipo ?? null,
    p_fuente: filters.fuente ?? null,
    p_categoria: filters.categoria ?? null,
    p_q: limpiarBusqueda(filters.q) || null,
    // Sin el filtro es undefined y no viaja en el JSON.
    p_util: filters.util ? true : undefined,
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

/** Lo más útil de los dos últimos días, con lo más reciente primero y un texto por
 *  historia. */
export async function fetchUtiles(): Promise<Resumen[]> {
  const { data, error } = await supabase
    .from("resumenes")
    // Sin el texto original ni el vector, que pesan más que todo lo demás.
    .select(
      "id, tipo, id_url, url_canonica, titulo, resumen, fuente, autor, imagen_url, categoria, lang, cluster_id, needs_review, published_at, created_at"
    )
    .or(SOLO_UTILES)
    .eq("needs_review", false)
    .gte("published_at", iso(Date.now() - 2 * DAY))
    .order("published_at", { ascending: false });
  if (error) {
    // Es un dato añadido: sin él, la lista se sigue pudiendo leer.
    console.error("No se pudo leer lo más útil:", error);
    return [];
  }
  return collapseClusters(data as Resumen[]);
}

/** De estas noticias, las que llevan la marca «Útil»: basta con que lo sea algún
 *  texto de su historia, aunque la lista enseñe otro más reciente. Si el que enseña
 *  es de opinión, no la lleva. */
export async function fetchMarcadas(rows: Resumen[]): Promise<Set<number>> {
  const grupos = rows.flatMap((r) => r.cluster_id ?? []);
  const { data, error } = await supabase
    .from("resumenes")
    .select("id, cluster_id")
    .or(SOLO_UTILES)
    .or(`id.in.(${rows.map((r) => r.id)}),cluster_id.in.(${grupos})`);
  if (error) {
    // Es un dato añadido: sin él, la lista se sigue pudiendo leer.
    console.error("No se pudo leer qué historias son útiles:", error);
    return new Set();
  }
  const utiles = new Set(data.map((r) => r.cluster_id ?? -r.id));
  return new Set(
    rows
      .filter((r) => r.categoria !== "opinion" && utiles.has(r.cluster_id ?? -r.id))
      .map((r) => r.id)
  );
}

/** Cuándo entró cada historia reciente, en el orden de la lista. Con ello, el
 *  navegador cuenta las que son nuevas desde la visita anterior. */
export async function fetchEntradas(filtros: Filtros): Promise<number[] | null> {
  let consulta = supabase
    .from("resumenes")
    .select("cluster_id, created_at")
    .gte("published_at", iso(Date.now() - MARGEN));
  for (const clave of ["tipo", "fuente", "categoria"] as const) {
    const valor = filtros[clave];
    if (valor) consulta = consulta.eq(clave, valor);
  }
  if (filtros.util) consulta = consulta.or(SOLO_UTILES);
  const { data, error } = await consulta
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    // Es un dato añadido: sin él, la lista se sigue pudiendo leer.
    console.error("No se pudo leer cuándo entró cada historia:", error);
    return null;
  }
  return collapseClusters(data).map((r) => Date.parse(r.created_at));
}

/** Devuelve solo el primer item de cada cluster (el más reciente, por orden previo). */
export function collapseClusters<T extends { cluster_id: number | null }>(
  rows: T[]
): T[] {
  const seen = new Set<number>();
  const out: T[] = [];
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

/** Cómo cuentan cada noticia los demás medios, por id y con un texto por medio.
 *  Va aparte de la lista para no perder ninguno: al filtrar por una fuente, la
 *  lista solo trae esa. */
export async function fetchCoberturas(
  rows: Resumen[]
): Promise<Map<number, Cobertura[]>> {
  const coberturas = new Map<number, Cobertura[]>();
  const agrupadas = rows.filter((r) => r.cluster_id != null && r.published_at);
  if (agrupadas.length === 0) return coberturas;

  const fechas = agrupadas.map((r) => Date.parse(r.published_at!));
  const { data, error } = await supabase
    .from("resumenes")
    .select("id, titulo, fuente, published_at, cluster_id")
    .in("cluster_id", agrupadas.map((r) => r.cluster_id))
    .not("fuente", "is", null)
    .gte("published_at", iso(Math.min(...fechas) - MISMA_HISTORIA))
    .lte("published_at", iso(Math.max(...fechas) + MISMA_HISTORIA))
    .order("published_at", { ascending: false });
  if (error) {
    // Es un dato añadido: sin él, la lista se sigue pudiendo leer.
    console.error("No se pudieron leer las fuentes de cada historia:", error);
    return coberturas;
  }

  for (const row of agrupadas) {
    const otras = new Map<string, Cobertura>();
    for (const { cluster_id, ...otra } of data) {
      const separacion = Date.parse(otra.published_at) - Date.parse(row.published_at!);
      if (
        cluster_id === row.cluster_id &&
        otra.fuente !== row.fuente &&
        Math.abs(separacion) <= MISMA_HISTORIA &&
        !otras.has(otra.fuente)
      ) {
        otras.set(otra.fuente, otra);
      }
    }
    if (otras.size > 0) coberturas.set(row.id, [...otras.values()]);
  }
  return coberturas;
}

// React.cache deduplica las llamadas con los mismos argumentos en una
// sola request. La página /noticia/[id] llama a fetchResumen tanto en
// generateMetadata como en el render principal: sin cache son 2 queries
// idénticas a Supabase, con cache es 1.
export const fetchResumen = cache(
  async (id: number): Promise<Resumen | null> => {
    const { data, error } = await supabase
      .from("resumenes")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    // Que falle la base de datos no es que la noticia no exista: sin lanzarlo,
    // saldría la página de «ya no está».
    if (error) throw error;
    return data;
  }
);

/** La noticia que sigue a esta en la lista, para leer una detrás de otra. */
export async function fetchSiguiente(item: Resumen): Promise<Cobertura | null> {
  if (!item.published_at) return null;
  const { data: candidatas, error } = await supabase
    .from("resumenes")
    .select("id, titulo, fuente, published_at, cluster_id")
    .lt("published_at", item.published_at)
    .order("published_at", { ascending: false })
    .limit(20);
  if (error) {
    console.error("No se pudo leer la siguiente noticia:", error);
    return null;
  }

  // La lista solo enseña lo más reciente de cada historia: hay que saltarse las
  // que ya han salido más arriba, incluida esta.
  const { data: anteriores } = await supabase
    .from("resumenes")
    .select("cluster_id")
    .in("cluster_id", candidatas.flatMap((c) => c.cluster_id ?? []))
    .gte("published_at", item.published_at);
  const yaVistas = new Set(anteriores?.map((a) => a.cluster_id));
  return candidatas.find((c) => !yaVistas.has(c.cluster_id)) ?? null;
}

export type Destacada = { item: Resumen; fuentes: number };

/** Lo que envía la newsletter de los lunes: las historias de la última semana que
 *  pueden servir a quien trabaja con IA, elegidas como en `fetchUtiles`. Primero
 *  van las que más medios han contado y, a igualdad, las más recientes. */
export async function fetchDestacadas(limit = 10): Promise<Destacada[]> {
  const { data, error } = await supabase
    .from("resumenes")
    .select("id, fuente, categoria, cluster_id, needs_review, utilidad")
    .gte("published_at", iso(Date.now() - 7 * DAY))
    .order("published_at", { ascending: false });
  if (error) throw error;

  const historias = new Map<
    number,
    { id: number; nivel: number; fuentes: Set<string> }
  >();
  for (const row of data) {
    const clave = row.cluster_id ?? -row.id;
    const util = row.utilidad === "util" && row.categoria !== "opinion";
    const nivel = row.needs_review ? 0 : util ? 2 : 1;
    let historia = historias.get(clave);
    if (!historia) {
      historia = { id: row.id, nivel, fuentes: new Set() };
      historias.set(clave, historia);
    }
    // La representa su texto más reciente entre los de mejor nivel.
    if (nivel > historia.nivel) {
      historia.id = row.id;
      historia.nivel = nivel;
    }
    if (row.fuente) historia.fuentes.add(row.fuente);
  }

  const orden = [...historias.values()].sort(
    (a, b) => b.fuentes.size - a.fuentes.size
  );
  // Las demás solo entran si, sin ellas, el correo saldría casi vacío. Y las que
  // llevan aviso, las últimas.
  const elegidas = (
    [2, 1]
      .map((nivel) => orden.filter((h) => h.nivel >= nivel))
      .find((historias) => historias.length >= 3) ?? orden
  ).slice(0, limit);

  const { data: items, error: errorItems } = await supabase
    .from("resumenes")
    .select("*")
    .in("id", elegidas.map((h) => h.id));
  if (errorItems) throw errorItems;
  return elegidas.flatMap(({ id, fuentes }) => {
    const item = items.find((i) => i.id === id);
    return item ? [{ item: item as Resumen, fuentes: fuentes.size }] : [];
  });
}

/** Medios y canales con algo publicado aquí en el último mes. */
export async function fetchFuentesRecientes(): Promise<{
  medios: string[];
  canales: string[];
}> {
  const { data, error } = await supabase
    .from("resumenes")
    .select("fuente, tipo")
    .not("fuente", "is", null)
    .gte("created_at", iso(Date.now() - 30 * DAY))
    .order("id", { ascending: false })
    .limit(1000);
  if (error) throw error;
  const deTipo = (tipo: string) =>
    [...new Set(data.filter((r) => r.tipo === tipo).map((r) => r.fuente as string))]
      .sort((a, b) => a.localeCompare(b, "es"));
  return { medios: deTipo("noticia"), canales: deTipo("video") };
}

async function leerFilas(util = false): Promise<Fila[]> {
  const filas: Fila[] = [];
  // Supabase recorta cada respuesta (1000 filas por defecto) sin avisar:
  // pedimos páginas hasta que llegue una vacía.
  for (;;) {
    const consulta = supabase
      .from("resumenes")
      .select("id, fuente, tipo, categoria, cluster_id")
      .not("fuente", "is", null);
    const { data, error } = await (util ? consulta.or(SOLO_UTILES) : consulta)
      .order("id")
      .range(filas.length, filas.length + 999);
    if (error) throw error;
    if (data.length === 0) return filas;
    for (const r of data) {
      filas.push([r.fuente, r.tipo, r.categoria, r.cluster_id ?? -r.id]);
    }
  }
}

// Leer toda la tabla en cada visita sería lento. Se guarda con la última noticia
// como clave, así que se vuelve a leer en cuanto entra otra.
const readCatalogo = unstable_cache(
  async (_ultima: number) => leerFilas(),
  ["catalogo"],
  { revalidate: 24 * 3600 }
);

/** Las noticias que cuentan los filtros, todas o solo las útiles, y cuándo entró la
 *  última. Si no se pueden leer, la web sigue sin esos datos. */
export async function fetchCatalogo(util: boolean): Promise<{
  filas: Fila[];
  actualizado: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from("resumenes")
      .select("id, created_at")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { filas: [], actualizado: null };
    // Las útiles son pocas y no se guardan: se juzgan minutos después de entrar.
    const filas = util ? await leerFilas(true) : await readCatalogo(data.id);
    return { filas, actualizado: data.created_at };
  } catch (err) {
    console.error("No se pudo leer el catálogo:", err);
    return { filas: [], actualizado: null };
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

function iso(ms: number): string {
  return new Date(ms).toISOString();
}
