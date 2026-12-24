import { PlayIcon } from "@/components/icons";
import { Tag } from "@/components/Tag";
import { formatRelativeDate } from "@/lib/format";
import { CATEGORIA_LABEL, nombreFuente, type Resumen } from "@/lib/noticias";

/** Fuente, hora, tipo y categoría de una noticia de la lista. En móvil, en una
 *  línea; en escritorio, en columna, salvo que se pida en línea. */
export function StoryMeta({
  item,
  read,
  util = false,
  enLinea = false,
  className = "",
}: {
  item: Resumen;
  read: boolean;
  util?: boolean;
  enLinea?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`text-[0.8125rem] leading-5 text-muted-fg ${
        enLinea
          ? "dot-list"
          : "max-lg:dot-list lg:flex lg:flex-col lg:items-start lg:gap-y-0.5"
      } ${className}`}
    >
      {item.fuente && (
        <span className="font-semibold text-fg-strong">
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
      {util && (
        <span>
          <Tag>Útil</Tag>
        </span>
      )}
      {read && <span>Leído</span>}
    </div>
  );
}
