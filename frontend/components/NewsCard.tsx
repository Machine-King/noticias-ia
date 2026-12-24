"use client";

import { CoverImage } from "@/components/CoverImage";
import { Highlight } from "@/components/Highlight";
import { AlertIcon } from "@/components/icons";
import { SourceCount } from "@/components/SourceCount";
import { StoryMeta } from "@/components/StoryMeta";
import { fragmento } from "@/lib/busqueda";
import {
  fotoDe,
  nombreFuente,
  type Cobertura,
  type Resumen,
} from "@/lib/noticias";
import { useIsRead } from "@/lib/useIsRead";

const enumeracion = new Intl.ListFormat("es");

/** Una noticia de la lista. En móvil, los datos van en una línea sobre el
 *  titular; en escritorio, en una columna a su izquierda. */
export function NewsCard({
  item,
  otras = [],
  util,
  heading: Heading = "h3",
  pattern,
  marca,
  priority = false,
}: {
  item: Resumen;
  /** Cómo la cuentan los demás medios. */
  otras?: Cobertura[];
  /** Lleva la marca «Útil». */
  util?: boolean;
  heading?: "h2" | "h3";
  /** Lo buscado, para marcarlo. */
  pattern: RegExp | null;
  /** Rótulo sobre la línea que la separa de la anterior. */
  marca?: string;
  priority?: boolean;
}) {
  const read = useIsRead(item.id);
  const foto = fotoDe(item);

  // Hasta tres medios con su nombre; si hay más, «Xataka, ABC y 2 más».
  const nombres = otras.map((o) => nombreFuente(o.fuente));
  const nombradas =
    nombres.length > 3
      ? [...nombres.slice(0, 2), `${nombres.length - 2} más`]
      : nombres;

  return (
    <li
      className={`group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t pb-4 sm:grid-rows-[auto_auto_1fr] lg:grid-cols-[9.5rem_minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-6 ${
        marca ? "mt-2 border-field pt-5" : "border-border pt-4"
      }`}
    >
      {marca && (
        <p className="absolute left-0 top-0 -translate-y-1/2 bg-bg pr-3 text-xs font-medium text-fg-strong">
          {marca}
        </p>
      )}

      <StoryMeta
        item={item}
        read={read}
        util={util}
        className="col-span-2 mb-1.5 lg:col-span-1 lg:row-span-2 lg:mb-0 lg:pt-1"
      />

      <Heading
        className={`max-w-3xl text-balance text-[1.0625rem] font-semibold leading-snug tracking-tight sm:text-xl sm:leading-[1.3] ${
          read ? "text-muted-fg" : "text-fg-strong"
        }`}
      >
        {/* El enlace es solo el titular, pero se puede pulsar toda la fila. */}
        <a
          href={`/noticia/${item.id}`}
          // Adonde lleva «Ir a donde lo dejaste».
          id={marca && "visto"}
          data-story
          className={`decoration-1 underline-offset-4 after:absolute after:-inset-x-2 after:inset-y-0 after:rounded-lg focus:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-fg-strong group-hover:underline ${
            marca ? "scroll-mt-36" : "scroll-mt-28"
          }`}
        >
          <Highlight text={item.titulo} pattern={pattern} />
        </a>
      </Heading>

      {foto && (
        <CoverImage
          src={foto}
          ancho={256}
          priority={priority}
          className={`pointer-events-none h-16 w-24 rounded-lg sm:row-span-2 sm:h-20 sm:w-32 lg:h-[6.1875rem] lg:w-44 ${
            read ? "opacity-60" : ""
          }`}
        />
      )}

      <div className="col-span-2 mt-1.5 sm:col-span-1 sm:col-start-1 sm:mt-1 lg:col-start-2">
        {item.needs_review && (
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertIcon className="h-3.5 w-3.5" />
            Compruébalo en la fuente
          </p>
        )}
        <p className="line-clamp-2 max-w-[68ch] text-[0.9375rem] leading-relaxed text-fg-soft">
          <Highlight text={fragmento(item.resumen, pattern)} pattern={pattern} />
        </p>
        {otras.length > 0 && (
          <p className="mt-2 text-sm text-fg-soft">
            <SourceCount total={otras.length + 1} /> También en{" "}
            {enumeracion.format(nombradas)}
          </p>
        )}
      </div>
    </li>
  );
}
