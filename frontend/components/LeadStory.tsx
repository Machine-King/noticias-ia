"use client";

import { CoverImage } from "@/components/CoverImage";
import { Highlight } from "@/components/Highlight";
import { StoryMeta } from "@/components/StoryMeta";
import { Titulares } from "@/components/Titulares";
import { fotoDe, type Cobertura, type Resumen } from "@/lib/noticias";
import { useIsRead } from "@/lib/useIsRead";

/** La historia que abre la portada, mucho mayor que las demás. Si la cuentan
 *  varios medios, con el titular de cada uno. En el móvil enseña menos, para que
 *  la segunda historia no quede lejos. */
export function LeadStory({
  item,
  otras = [],
  heading: Heading = "h2",
}: {
  item: Resumen;
  otras?: Cobertura[];
  heading?: "h2" | "h3";
}) {
  const read = useIsRead(item.id);
  const foto = fotoDe(item);

  return (
    <section className="border-t border-border pb-5 pt-4 sm:pb-7 sm:pt-6">
      <div className="group relative grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-10">
        <div>
          <StoryMeta item={item} read={read} enLinea className="mb-2.5 sm:mb-3" />
          <Heading
            className={`max-w-[24ch] text-balance text-[1.625rem] font-bold leading-[1.12] tracking-[-0.025em] sm:text-4xl sm:leading-[1.1] lg:text-[2.625rem] lg:leading-[1.08] ${
              read ? "text-fg-soft" : "text-fg-strong"
            }`}
          >
            <a
              href={`/noticia/${item.id}`}
              data-story
              className="scroll-mt-28 decoration-2 underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-1 after:rounded-lg focus:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-fg-strong group-hover:underline"
            >
              <Highlight text={item.titulo} />
            </a>
          </Heading>
          <p className="mt-3 line-clamp-2 max-w-[60ch] text-pretty text-base leading-relaxed text-fg-soft sm:mt-4 sm:line-clamp-3 sm:text-[1.0625rem] sm:leading-relaxed">
            <Highlight text={item.resumen} />
          </p>
        </div>
        {foto && (
          <CoverImage
            src={foto}
            ancho={640}
            priority
            className="pointer-events-none aspect-[5/2] rounded-xl max-lg:mt-4 sm:aspect-[2/1] lg:aspect-[8/5] lg:w-[31rem]"
          />
        )}
      </div>

      {otras.length > 0 && (
        <div className="mt-4 sm:mt-7">
          <Titulares otras={otras.slice(0, 4)} breve>
            <p className="flex flex-wrap items-baseline justify-between gap-x-6 text-[0.9375rem]">
              <span>
                <strong className="font-bold">{otras.length + 1} fuentes.</strong> Así
                la titulan los demás medios
              </span>
              {otras.length > 2 && (
                <a
                  href={`/noticia/${item.id}#otras-fuentes`}
                  className={`-my-3 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-2 focus-visible:outline-primary-fg ${
                    otras.length > 4 ? "" : "sm:hidden"
                  }`}
                >
                  Ver los {otras.length} titulares
                </a>
              )}
            </p>
          </Titulares>
        </div>
      )}
    </section>
  );
}
