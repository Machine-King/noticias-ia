import {
  CATEGORIA_LABEL,
  CATEGORIAS,
  nombreFuente,
  type Categoria,
  type Filtros,
  type Tipo,
} from "./noticias";

/** Una noticia, solo con lo que hace falta para contarla en los filtros. */
export type Fila = [
  fuente: string,
  tipo: Tipo,
  categoria: Categoria | null,
  historia: number,
];

export type Opcion = { valor: string; nombre: string; total?: number };

export type Opciones = {
  categorias: Opcion[];
  medios: Opcion[];
  canales: Opcion[];
};

/** Opciones de los filtros con las historias que daría cada una, contando con
 *  los demás filtros puestos. Las que no darían ninguna no salen. */
export function contarOpciones(filas: Fila[], filtros: Filtros): Opciones {
  const { tipo, fuente, categoria, q } = filtros;
  const porCategoria = new Map<string, Set<number>>();
  const porFuente = new Map<string, Set<number>>();
  const canales = new Set<string>();

  // La opción elegida sale siempre, aunque no dé nada o no se hayan leído.
  if (fuente) porFuente.set(fuente, new Set());

  for (const [f, t, c, historia] of filas) {
    if (t === "video") canales.add(f);
    if (tipo && t !== tipo) continue;
    if (c && (!fuente || f === fuente)) anotar(porCategoria, c, historia);
    if (!categoria || c === categoria) anotar(porFuente, f, historia);
  }

  // Los totales no cuentan con la búsqueda: con una puesta, engañarían.
  const total = (historias?: Set<number>) =>
    q || filas.length === 0 ? undefined : (historias?.size ?? 0);

  const fuentes = [...porFuente]
    .map(([valor, historias]) => ({
      valor,
      nombre: nombreFuente(valor),
      total: total(historias),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return {
    categorias: CATEGORIAS.filter(
      (c) => filas.length === 0 || porCategoria.has(c) || c === categoria
    ).map((c) => ({
      valor: c,
      nombre: CATEGORIA_LABEL[c],
      total: total(porCategoria.get(c)),
    })),
    medios: fuentes.filter((f) => !canales.has(f.valor)),
    canales: fuentes.filter((f) => canales.has(f.valor)),
  };
}

function anotar(mapa: Map<string, Set<number>>, clave: string, n: number) {
  const historias = mapa.get(clave);
  if (historias) historias.add(n);
  else mapa.set(clave, new Set([n]));
}
