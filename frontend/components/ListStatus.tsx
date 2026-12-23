"use client";

import { ListLink } from "@/components/ListLink";
import { listHref, POR_PAGINA, type Filtros } from "@/lib/noticias";
import { useNovedades } from "@/lib/useNovedades";

/** Qué hay en la lista: «174 historias · Actualizado hace 2 h». A quien vuelve le
 *  dice también cuántas son nuevas y le lleva a donde lo dejó. */
export function ListStatus({
  total,
  actualizado,
  entradas,
  filtros,
  page,
}: {
  total: number;
  /** «hace 2 h», o vacío si no se sabe. */
  actualizado: string;
  /** Cuándo entró cada historia reciente, en el orden de la lista. */
  entradas: number[] | null;
  filtros: Filtros;
  page: number;
}) {
  const novedades = useNovedades(entradas);

  return (
    <>
      {total.toLocaleString("es-ES")} {filtros.tipo ?? "historia"}
      {total === 1 ? "" : "s"}
      {novedades && (
        <>
          ,{" "}
          <span className="font-medium text-fg-strong">
            {contarNuevas(novedades.nuevas, filtros)} desde tu última visita
          </span>
        </>
      )}
      {novedades && novedades.nuevas > 0 && novedades.corte < total && (
        <EnlaceAlCorte corte={novedades.corte} filtros={filtros} page={page} />
      )}
      {actualizado && ` · Actualizado ${actualizado}`}
    </>
  );
}

/** «40 nuevas», «1 nuevo», «ninguna nueva» */
function contarNuevas(n: number, { tipo }: Filtros): string {
  const genero = tipo === "video" ? "o" : "a";
  return n === 0
    ? `ningun${genero} nuev${genero}`
    : `${n} nuev${genero}${n === 1 ? "" : "s"}`;
}

function EnlaceAlCorte({
  corte,
  filtros,
  page,
}: {
  corte: number;
  filtros: Filtros;
  page: number;
}) {
  const destino = Math.floor(corte / POR_PAGINA) + 1;
  // Ya ha quedado atrás.
  if (destino < page) return null;

  const clase = "link whitespace-nowrap py-3 text-fg-soft";
  const texto = "Ir a donde lo dejaste";
  return (
    <>
      {" · "}
      {destino === page ? (
        <a href="#visto" className={clase}>
          {texto}
        </a>
      ) : (
        <ListLink href={`${listHref(filtros, destino)}#visto`} className={clase}>
          {texto}
        </ListLink>
      )}
    </>
  );
}
