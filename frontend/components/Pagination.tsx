import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";
import { ListLink } from "@/components/ListLink";
import { listHref, type Filtros } from "@/lib/noticias";

type Props = {
  page: number;
  totalPages: number;
  filtros: Filtros;
};

export function Pagination({ page, totalPages, filtros }: Props) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Páginas"
      className="mt-10 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm"
    >
      {page > 1 && (
        <ListLink
          href={listHref(filtros, page - 1)}
          className="btn btn-secondary col-start-1 justify-self-start px-4"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Anterior
        </ListLink>
      )}
      <span className="col-start-2 text-center tabular-nums text-muted-fg">
        <span className="max-sm:sr-only">Página </span>
        {page} de {totalPages}
      </span>
      {page < totalPages && (
        <ListLink
          href={listHref(filtros, page + 1)}
          className="btn btn-secondary col-start-3 justify-self-end px-4"
        >
          Siguiente
          <ArrowRightIcon className="h-4 w-4" />
        </ListLink>
      )}
    </nav>
  );
}
