import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/BackLink";
import { CoverImage } from "@/components/CoverImage";
import { Highlight } from "@/components/Highlight";
import {
  AlertIcon,
  ArrowRightIcon,
  ExternalIcon,
  PlayIcon,
} from "@/components/icons";
import { MarkAsRead } from "@/components/MarkAsRead";
import { Titulares } from "@/components/Titulares";
import { VideoPlayer } from "@/components/VideoPlayer";
import { formatFullDate } from "@/lib/format";
import {
  autorVisible,
  CATEGORIA_LABEL,
  fotoDe,
  listHref,
  nombreFuente,
} from "@/lib/noticias";
import {
  fetchCoberturas,
  fetchResumen,
  fetchSiguiente,
} from "@/lib/queries";
import { RESPONSABLE } from "@/lib/site";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

type Props = { params: { id: string } };

/** null si la dirección no lleva un número de noticia. */
function readId({ id }: Props["params"]): number | null {
  const n = Number(id);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

const ACCION = "link inline-flex min-h-11 items-center sm:min-h-8";

function youtubeId(url: string): string | null {
  return url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1] ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = readId(params);
  const item = id && (await fetchResumen(id));
  // El de not-found.tsx: sin él, al cargar volvería a salir el de la portada.
  if (!item) return { title: "Esta página ya no está" };
  const description = item.resumen.slice(0, 160);
  return {
    title: item.titulo,
    description,
    alternates: { canonical: `/noticia/${id}` },
    openGraph: {
      title: item.titulo,
      description,
      // Sin foto propia, la de la web: aquí no se hereda la de app/.
      images: item.imagen_url ?? "/opengraph-image.png",
      type: "article",
      publishedTime: item.published_at ?? undefined,
    },
  };
}

export default async function NoticiaDetalle({ params }: Props) {
  const id = readId(params);
  const item = id && (await fetchResumen(id));
  if (!item) notFound();

  const [coberturas, siguiente] = await Promise.all([
    fetchCoberturas([item]),
    fetchSiguiente(item),
  ]);
  const otras = coberturas.get(item.id) ?? [];

  const isVideo = item.tipo === "video";
  const video = isVideo ? youtubeId(item.id_url) : null;
  const fuente = item.fuente && nombreFuente(item.fuente);
  const autor = autorVisible(item);
  const original = item.url_canonica ?? item.id_url;
  const formato = isVideo ? "video" : "artículo";
  const foto = fotoDe(item);
  const imagen = video ? null : foto;

  return (
    <article className="noticia mx-auto max-w-2xl">
      <div className="lg:col-span-2">
        <BackLink />
      </div>

      <div>
        <p className="dot-list mb-3 text-sm text-muted-fg">
          {item.published_at && (
            <time dateTime={item.published_at}>
              {formatFullDate(item.published_at)}
            </time>
          )}
          {isVideo && (
            <span className="flex items-center">
              <PlayIcon className="mr-1 h-3 w-3" />
              Video
            </span>
          )}
          {item.categoria && (
            <span>
              <a href={listHref({ categoria: item.categoria })} className="link">
                {CATEGORIA_LABEL[item.categoria]}
              </a>
            </span>
          )}
        </p>

        <h1 className="mb-4 text-balance text-3xl font-bold leading-tight tracking-tight text-fg-strong sm:text-4xl sm:leading-[1.15]">
          <Highlight text={item.titulo} />
        </h1>

        {/* Va antes del resumen: después, ya se habría leído como de una persona. */}
        <p className="mb-6 text-sm text-fg-soft">
          Resumen hecho con IA del{" "}
          <a
            href={original}
            target="_blank"
            rel="noreferrer"
            className="link py-3 font-medium"
          >
            {formato} {fuente ? `de ${fuente}` : "original"}
            <ExternalIcon className="ml-1 inline h-3.5 w-3.5" />
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        </p>

        {item.needs_review && (
          <p className="mb-5 flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              La IA ha deducido parte de este resumen o el original era ambiguo.
              Antes de citarlo, compruébalo en {fuente ?? "el original"}.
            </span>
          </p>
        )}

        <p className="text-pretty text-lg leading-relaxed text-fg sm:text-xl sm:leading-relaxed">
          <Highlight text={item.resumen} />
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
          <a
            href={original}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
          >
            {isVideo ? "Ver en YouTube" : fuente ? `Leer en ${fuente}` : "Leer el original"}
            <ExternalIcon className="h-4 w-4" />
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
          {/* Junto al original, que es lo que firma: el resumen es de la IA. */}
          {autor && (
            <p className="text-sm text-muted-fg">
              Un {formato} de {autor}
            </p>
          )}
        </div>

        {video && (
          <div className="mt-8">
            <VideoPlayer
              youtubeId={video}
              titulo={item.titulo}
              imagen={foto}
            />
          </div>
        )}
      </div>

      <aside className="mt-8 grid content-start gap-6 empty:hidden lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mt-0">
        {imagen && (
          <CoverImage
            src={imagen}
            ancho={640}
            priority
            className="aspect-video rounded-xl"
          />
        )}
        {otras.length > 0 && (
          <section id="otras-fuentes" className="scroll-mt-24">
            <Titulares otras={otras}>
              <h2 className="text-lg font-bold leading-snug tracking-tight">
                Otras fuentes cubren esta historia
              </h2>
            </Titulares>
          </section>
        )}
      </aside>

      <div>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 text-sm text-fg-soft">
          {item.fuente && (
            <a href={listHref({ fuente: item.fuente })} className={ACCION}>
              Más de {fuente}
            </a>
          )}
          <MarkAsRead id={item.id} />
          <a
            href={avisoDeError(item.titulo, `${SITE_URL}/noticia/${item.id}`)}
            className={ACCION}
          >
            Avisar de un error
          </a>
          <a href="/como-funciona" className={ACCION}>
            Cómo se hacen los resúmenes
          </a>
        </div>

        {siguiente && (
          <a
            href={`/noticia/${siguiente.id}`}
            className="group mt-4 flex items-center justify-between gap-6 border-t border-border pt-5"
          >
            <span>
              <span className="block text-sm text-muted-fg">Siguiente noticia</span>
              <span className="mt-1 line-clamp-3 font-semibold leading-snug text-fg-strong underline-offset-4 group-hover:underline">
                <Highlight text={siguiente.titulo} />
              </span>
            </span>
            <ArrowRightIcon className="h-5 w-5 shrink-0 text-fg-soft" />
          </a>
        )}
      </div>
    </article>
  );
}

/** Un correo ya empezado, con la noticia de la que se avisa. */
function avisoDeError(titulo: string, url: string): string {
  const asunto = encodeURIComponent(`Error en “${titulo}”`);
  const cuerpo = encodeURIComponent(`${url}\n\nQué está mal:\n`);
  return `mailto:${RESPONSABLE.email}?subject=${asunto}&body=${cuerpo}`;
}
