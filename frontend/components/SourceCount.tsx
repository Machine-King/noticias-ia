/** Cuántos medios cuentan una historia. */
export function SourceCount({ total }: { total: number }) {
  return (
    <span className="mr-1 whitespace-nowrap rounded bg-primary-soft px-1.5 py-0.5 text-xs font-semibold text-primary-fg">
      {total} fuentes
    </span>
  );
}
