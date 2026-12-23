/** Las palabras de una búsqueda dentro de los textos, para marcarlas. */

/** Minúsculas y sin tildes, letra a letra para que las posiciones sean las del
 *  texto. La ñ se queda: «año» no es «ano». Igual que en schema.sql. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[à-öø-ÿ]/g, (c) => (c === "ñ" ? c : c.normalize("NFD")[0]));
}

/** Lo que se envía a la base de datos: sin comillas ni comodines de SQL. */
export function limpiarBusqueda(q = ""): string {
  return q.replace(/["“”«»%_]/g, " ").replace(/\s+/g, " ").trim();
}

// En casi cualquier resumen: marcarlas solo llenaría la lista de amarillo.
const VACIAS = new Set(
  "a al con de del el en la las lo los para por que se su un una y".split(" ")
);

/** Encuentra las palabras buscadas en un texto ya normalizado. */
export function patronBusqueda(q?: string): RegExp | null {
  const palabras = normalizar(limpiarBusqueda(q)).split(" ").filter(Boolean);
  const utiles = palabras.filter((p) => !VACIAS.has(p));
  if (utiles.length === 0) return null;
  const partes = utiles
    .sort((a, b) => b.length - a.length)
    .map((p) => {
      const literal = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Las muy cortas, solo enteras: «ia» está en «noticia» y en «inicial».
      return p.length > 2 ? literal : `\\b${literal}\\b`;
    });
  return new RegExp(partes.join("|"), "g");
}

/** El resumen desde donde aparece lo buscado: la lista solo enseña dos líneas. */
export function fragmento(resumen: string, patron: RegExp | null): string {
  const i = patron ? normalizar(resumen).search(patron) : -1;
  if (i < 90) return resumen;
  return `… ${resumen.slice(resumen.lastIndexOf(" ", i - 40) + 1)}`;
}
