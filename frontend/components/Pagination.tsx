import Link from "next/link";

type Props = {
  page: number;
  pageSize: number;
  total: number;
  searchParams: Record<string, string | string[] | undefined>;
};

export function Pagination({ page, pageSize, total, searchParams }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  function buildHref(p: number) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      if (Array.isArray(v)) v.forEach((x) => params.append(k, x));
      else if (v) params.set(k, v);
    }
    params.set("page", String(p));
    return `/?${params.toString()}`;
  }

  const prev = page > 1 ? buildHref(page - 1) : null;
  const next = page < totalPages ? buildHref(page + 1) : null;

  return (
    <nav className="mt-12 flex items-center justify-between text-sm">
      {prev ? (
        <Link
          href={prev}
          className="rounded-md border border-border bg-bg px-4 py-2 font-medium text-fg-soft hover:border-muted-fg/30 hover:bg-muted"
        >
          ← Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-fg">
        Página {page} de {totalPages}
      </span>
      {next ? (
        <Link
          href={next}
          className="rounded-md border border-border bg-bg px-4 py-2 font-medium text-fg-soft hover:border-muted-fg/30 hover:bg-muted"
        >
          Siguiente →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
