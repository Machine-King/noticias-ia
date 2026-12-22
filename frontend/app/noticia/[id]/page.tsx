import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/BackLink";
import { AlertIcon, PlayIcon } from "@/components/icons";
import { MarkAsRead } from "@/components/MarkAsRead";
import { formatRelativeDate } from "@/lib/format";
import { fetchClusterMembers, fetchResumen } from "@/lib/queries";
import { CATEGORIA_COLOR, CATEGORIA_LABEL } from "@/lib/supabase";

export const revalidate = 600;

function youtubeEmbed(url: string): string | null {
  const m = url.match(/(?:v=|youtu\.be\/)([\w-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const id = parseInt(params.id, 10);
  if (Number.isNaN(id)) return {};
  const item = await fetchResumen(id);
  if (!item) return {};
  const description = item.resumen.slice(0, 160);
  return {
    title: item.titulo,
    description,
    alternates: { canonical: `/noticia/${id}` },
    openGraph: {
      title: item.titulo,
      description,
      images: item.imagen_url ? [{ url: item.imagen_url }] : undefined,
      type: "article",
      publishedTime: item.published_at ?? undefined,
    },
    twitter: {
      card: item.imagen_url ? "summary_large_image" : "summary",
      title: item.titulo,
      description,
    },
  };
}

export default async function NoticiaDetalle({
  params,
}: {
  params: { id: string };
}) {
  const id = parseInt(params.id, 10);
  if (Number.isNaN(id)) notFound();

  const item = await fetchResumen(id);
  if (!item) notFound();

  const isVideo = item.tipo === "video";
  const embed = isVideo ? youtubeEmbed(item.id_url) : null;

  // Otras coberturas de la misma historia, si está clusterizada.
  const others =
    item.cluster_id != null
      ? (await fetchClusterMembers(item.cluster_id)).filter(
          (r) => r.id !== item.id
        )
      : [];

  return (
    <article className="mx-auto max-w-3xl">
      <MarkAsRead id={item.id} />

      <BackLink />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-fg">
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
            isVideo
              ? "bg-red-50 text-red-700 border border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30"
              : "bg-muted text-fg-soft border border-border"
          }`}
        >
          {isVideo && <PlayIcon className="h-3 w-3" />}
          {isVideo ? "Video" : "Noticia"}
        </span>
        {item.fuente && (
          <span className="font-medium text-fg-soft">{item.fuente}</span>
        )}
        {item.published_at && (
          <span>· {formatRelativeDate(item.published_at)}</span>
        )}
        {item.categoria && (
          <span
            className={`ml-auto rounded-md border px-2 py-0.5 text-xs font-medium ${
              CATEGORIA_COLOR[item.categoria]
            }`}
          >
            {CATEGORIA_LABEL[item.categoria]}
          </span>
        )}
      </div>

      <h1 className="mb-8 text-3xl font-bold leading-tight tracking-tight text-fg-strong sm:text-4xl">
        {item.titulo}
      </h1>

      {embed ? (
        <div className="mb-8 aspect-video overflow-hidden rounded-xl border border-border bg-muted">
          <iframe
            src={embed}
            title={item.titulo}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : item.imagen_url ? (
        <div className="relative mb-8 aspect-video w-full overflow-hidden rounded-xl border border-border bg-muted">
          <Image
            src={item.imagen_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 768px"
            priority
            className="object-cover"
          />
        </div>
      ) : null}

      {item.needs_review && (
        <div className="mb-6 flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <b>Resumen pendiente de revisión.</b> El resumen automático contiene
            entidades que no se encontraron literalmente en el original.
            Recomendamos verificar con la fuente.
          </p>
        </div>
      )}

      <div className="mb-10 max-w-none">
        <p className="mb-2 text-sm text-muted-fg">
          Resumen generado con IA a partir del{" "}
          {isVideo ? "video" : "artículo"}{" "}
          {item.fuente ? (
            <>
              de{" "}
              <span className="font-medium text-fg-soft">{item.fuente}</span>
            </>
          ) : (
            "original"
          )}
        </p>
        <p className="text-lg leading-relaxed text-fg">{item.resumen}</p>
      </div>

      {/* El autor firma el original, no el resumen: va junto a su enlace. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <a
          href={item.url_canonica ?? item.id_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-fg-strong px-5 py-2.5 text-sm font-medium text-bg transition hover:bg-fg-strong/90"
        >
          Ver original →
        </a>
        {item.autor && (
          <p className="text-sm text-muted-fg">
            {isVideo ? "Video" : "Artículo"} original de{" "}
            {item.autor.replace(/\s*,\s*/g, ", ")}
          </p>
        )}
      </div>

      {others.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-3 text-lg font-semibold tracking-tight text-fg-strong">
            Otras fuentes cubren esta historia
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-bg">
            {others.map((o) => (
              <li key={o.id}>
                <a
                  href={`/noticia/${o.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm transition hover:bg-muted"
                >
                  <span className="line-clamp-1 text-fg">{o.titulo}</span>
                  <span className="shrink-0 text-xs text-muted-fg">
                    {o.fuente}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
