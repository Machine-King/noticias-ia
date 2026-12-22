"use server";

/** Búsqueda semántica server-side.
 *
 * Genera el embedding del query con @xenova/transformers (mismo modelo MiniLM
 * multilingual que el scraper) y llama al RPC `match_resumenes` en Supabase.
 *
 * Cache en memoria del módulo: el modelo se carga una vez por instancia
 * de Vercel. Esto puede tardar ~5-10 s la primera vez (cold start).
 */

import { searchSemantic, type SemanticFilters } from "./queries";
import type { Resumen } from "./supabase";

const MODEL_ID = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

let _extractor: unknown | null = null;

async function getExtractor() {
  if (_extractor) return _extractor;
  try {
    const { pipeline } = await import("@xenova/transformers");
    _extractor = await pipeline("feature-extraction", MODEL_ID);
    return _extractor;
  } catch (err) {
    console.error("No se pudo cargar el modelo de embeddings:", err);
    return null;
  }
}

export async function searchSemanticServer(
  query: string,
  matchCount = 24,
  filters: SemanticFilters = {}
): Promise<Resumen[]> {
  const extractor = await getExtractor();
  if (!extractor) return [];

  try {
    // @ts-expect-error - el tipo del pipeline es opaco
    const output = await extractor(query, { pooling: "mean", normalize: true });
    // output.data es Float32Array de tamaño 384
    const embedding = Array.from(output.data as Float32Array);
    return await searchSemantic(embedding, matchCount, filters);
  } catch (err) {
    console.error("Error en searchSemanticServer:", err);
    return [];
  }
}
