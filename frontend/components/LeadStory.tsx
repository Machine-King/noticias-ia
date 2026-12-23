"use client";

import { CoverImage } from "@/components/CoverImage";
import { SourceCount } from "@/components/SourceCount";
import { StoryMeta } from "@/components/StoryMeta";
import { formatRelativeDate } from "@/lib/format";
import { nombreFuente, type Cobertura, type Resumen } from "@/lib/noticias";
import { useIsRead } from "@/lib/useIsRead";

/** La historia que abre la portada: de las útiles, la que más medios cuentan,
 *  con el titular de cada uno. Usa las mismas columnas que la lista. En el móvil
 *  enseña menos, para que la segunda historia no quede lejos. */
export function LeadStory({
  item,
  otras,
  heading: Heading = "h2",
}: {
  item: Resumen;
  otras: Cobertura[];
  heading?: "h2" | "h3";
}) {
  const read = useIsRead(item.id);

  return (
    <section className="border-t border-border pt-5 sm:pb-3">
      <div className="group relative grid lg:grid-cols-[10rem_minmax(0,1fr)_24rem] lg:gap-x-6">
        <StoryMeta item={item} read={read} className="mb-2 lg:mb-0 lg:pt-1.5" />
        <div>
          <Heading
            className={`text-balance text-2xl font-bold leading-[1.15] tracking-tight sm:text-3xl sm:leading-[1.15] ${
              read ? "text-muted-fg" : "text-fg-strong"
            }`}
          >
            <a
              href={`/noticia/${item.id}`}
              data-story
              className="scroll-mt-28 decoration-2 underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-1 after:rounded-lg focus:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-fg-strong group-hover:underline"
            >
              {item.titulo}
            </a>
          </Heading>
          <p className="mt-3 line-clamp-2 leading-relaxed text-fg-soft sm:line-clamp-4">
            {item.resumen}
          </p>
        </div>
        {item.imagen_url && (
          <CoverImage
            src={item.imagen_url}
            sizes="(max-width: 1024px) 100vw, 384px"
            priority
            className="pointer-events-none aspect-[5/2] rounded-xl max-lg:mt-4 lg:aspect-video"
          />
        )}
      </div>

      <div className="mt-5 sm:mt-6 lg:pl-[11.5rem]">
        <p className="mb-3 text-sm text-fg-soft">
          <SourceCount total={otras.length + 1} /> Así la titulan los demás medios
        </p>
        <ul role="list" className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {otras.slice(0, 4).map((o, i) => (
            <li key={o.id} className={i > 1 ? "max-sm:hidden" : ""}>
              <a
                href={`/noticia/${o.id}`}
                className="group block min-h-11 rounded-sm sm:min-h-0"
              >
                <span className="block text-xs text-muted-fg">
                  {nombreFuente(o.fuente)} ·{" "}
                  <time dateTime={o.published_at} suppressHydrationWarning>
                    {formatRelativeDate(o.published_at)}
                  </time>
                </span>
                <span className="line-clamp-2 text-sm font-medium leading-snug text-fg underline-offset-2 group-hover:underline">
                  {o.titulo}
                </span>
              </a>
            </li>
          ))}
        </ul>
        {otras.length > 2 && (
          <a
            href={`/noticia/${item.id}#otras-fuentes`}
            className={`link mt-1 inline-flex min-h-11 items-center text-sm text-fg-soft sm:mt-2 sm:min-h-8 ${
              otras.length > 4 ? "" : "sm:hidden"
            }`}
          >
            Ver los {otras.length} titulares
          </a>
        )}
      </div>
    </section>
  );
}
