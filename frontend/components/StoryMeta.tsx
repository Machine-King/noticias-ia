import { PlayIcon } from "@/components/icons";
import { formatRelativeDate } from "@/lib/format";
import { CATEGORIA_LABEL, nombreFuente, type Resumen } from "@/lib/noticias";

/** Fuente, hora, tipo y categoría de una noticia de la lista. En móvil, en una
 *  línea; en escritorio, en columna. */
export function StoryMeta({
  item,
  read,
  className = "",
}: {
  item: Resumen;
  read: boolean;
  className?: string;
}) {
  return (
    <div
      className={`text-xs text-muted-fg max-lg:dot-list lg:flex lg:flex-col lg:items-start lg:gap-y-1 ${className}`}
    >
      {item.fuente && (
        <span className="font-medium text-fg-soft">
          {nombreFuente(item.fuente)}
        </span>
      )}
      {item.published_at && (
        <span>
          <time dateTime={item.published_at} suppressHydrationWarning>
            {formatRelativeDate(item.published_at)}
          </time>
        </span>
      )}
      {item.tipo === "video" && (
        <span className="flex items-center">
          <PlayIcon className="mr-1 h-3 w-3" />
          Video
        </span>
      )}
      {item.categoria && <span>{CATEGORIA_LABEL[item.categoria]}</span>}
      {read && <span>Leído</span>}
    </div>
  );
}
