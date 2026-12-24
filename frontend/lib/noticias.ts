/** Tipos y nombres de las noticias. Van aparte del cliente de Supabase para que
 *  los componentes que los usan no lo carguen en el navegador. */

export type Tipo = "noticia" | "video";

export type Categoria =
  | "producto"
  | "investigacion"
  | "regulacion"
  | "negocios"
  | "tutorial"
  | "opinion";

export const CATEGORIA_LABEL: Record<Categoria, string> = {
  producto: "Producto",
  investigacion: "Investigación",
  regulacion: "Regulación",
  negocios: "Negocios",
  tutorial: "Tutorial",
  opinion: "Opinión",
};

export const CATEGORIAS = Object.keys(CATEGORIA_LABEL) as Categoria[];

export type Resumen = {
  id: number;
  tipo: Tipo;
  id_url: string;
  url_canonica: string | null;
  titulo: string;
  resumen: string;
  fuente: string | null;
  autor: string | null;
  imagen_url: string | null;
  categoria: Categoria | null;
  lang: string | null;
  cluster_id: number | null;
  needs_review: boolean;
  published_at: string | null;
  created_at: string;
};

/** Días que una noticia sale con foto. La web tiene miles de historias y Vercel
 *  reduce gratis 5.000 fotos al mes: un buscador que recorriera las antiguas
 *  dejaría sin foto a las nuevas. Son menos días de los que dura cada copia
 *  (next.config.mjs), para no gastar dos en la misma. */
const DIAS_CON_FOTO = 30;

export function fotoDe({
  imagen_url,
  published_at,
  created_at,
}: Resumen): string | null {
  const desde = Date.now() - DIAS_CON_FOTO * 24 * 3600 * 1000;
  return Date.parse(published_at ?? created_at) >= desde ? imagen_url : null;
}

/** Lo que se enseña de otro texto sobre la misma historia. */
export type Cobertura = {
  id: number;
  titulo: string;
  fuente: string;
  published_at: string;
};

// «OpenAI», «GPT-6.2», «5.6»: palabras con mayúscula de cuatro letras o más, y
// números de versión.
const NOMBRES = /\p{Lu}[\p{L}\d.-]{2,}[\p{L}\d]|\d+\.\d+/gu;

/** Si dos noticias son la misma historia o tratan de lo mismo: comparten la
 *  mitad de los nombres y versiones del titular, y al menos dos. */
export function mismoTema(a: Resumen, b: Resumen): boolean {
  if (mismaHistoria(a, b)) return true;
  const [x, y] = [a, b].map(({ titulo }) => new Set(titulo.match(NOMBRES)));
  const comunes = [...x].filter((nombre) => y.has(nombre)).length;
  return comunes >= 2 && comunes >= (x.size + y.size) / 3;
}

export function mismaHistoria(a: Resumen, b: Resumen): boolean {
  return a.id === b.id || (a.cluster_id != null && a.cluster_id === b.cluster_id);
}

/** Filtros de la lista, tal como van en la dirección. */
export type Filtros = {
  tipo?: Tipo;
  fuente?: string;
  categoria?: Categoria;
  /** Solo las historias que más pueden servir a quien trabaja con IA. */
  util?: "1";
  q?: string;
};

/** Historias en cada página de la lista. */
export const POR_PAGINA = 24;

export function listHref(filtros: Filtros, page = 1): string {
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor) params.set(clave, valor);
  }
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

// Es el nombre de un canal, pero a secas se lee como un tema.
const NOMBRE_FUENTE: Record<string, string> = {
  "Inteligencia Artificial": "Inteligencia Artificial (YouTube)",
};

export function nombreFuente(fuente: string): string {
  return NOMBRE_FUENTE[fuente] ?? fuente;
}

/** Quién firma el original, si dice algo que no diga ya la fuente. Muchos medios
 *  ponen ahí su nombre: «(abc)», «Redacción de Genbeta», «EFE EFE». */
export function autorVisible({ autor, fuente }: Resumen): string | null {
  const nombre = autor
    ?.replace(/\s*,\s*/g, ", ")
    .replace(/\b(\S+) \1\b/g, "$1")
    .trim();
  if (!nombre || /^\(.*\)$|agencias|redacción/i.test(nombre)) return null;
  const medio = fuente?.toLowerCase().match(/\p{L}{3,}/u)?.[0];
  return medio && nombre.toLowerCase().includes(medio) ? null : nombre;
}
