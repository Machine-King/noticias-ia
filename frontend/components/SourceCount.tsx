import { Tag } from "@/components/Tag";

/** Cuántos medios cuentan una historia. */
export function SourceCount({ total }: { total: number }) {
  return (
    <span className="mr-1">
      <Tag>{total} fuentes</Tag>
    </span>
  );
}
