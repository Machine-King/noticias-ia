"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { AlertIcon, PlayIcon } from "@/components/icons";
import { formatRelativeDate } from "@/lib/format";
import { isRead } from "@/lib/readState";
import {
  CATEGORIA_COLOR,
  CATEGORIA_LABEL,
  type Resumen,
} from "@/lib/supabase";

const enumeracion = new Intl.ListFormat("es");

/** Una noticia de la lista. En móvil, los datos van en una línea sobre el
 *  titular; en escritorio, en una columna a su izquierda. */
export function NewsCard({
  item,
  fuentes = [],
  priority = false,
}: {
  item: Resumen;
  /** Todos los medios que cubren la historia, incluido el de esta noticia. */
  fuentes?: string[];
  priority?: boolean;
}) {
  const isVideo = item.tipo === "video";
  const [imgFailed, setImgFailed] = useState(false);
  const [read, setRead] = useState(false);
  const showImage = !!item.imagen_url && !imgFailed;

  // Hasta tres medios con su nombre; si hay más, «Xataka, ABC y 2 más».
  const otras = fuentes.filter((f) => f !== item.fuente);
  const nombradas =
    otras.length > 3
      ? [...otras.slice(0, 2), `${otras.length - 2} más`]
      : otras;

  useEffect(() => {
    const sync = () => setRead(isRead(item.id));
    sync();
    // Al volver de la ficha, el navegador puede restaurar esta página tal
    // como estaba, sin montar de nuevo la noticia.
    window.addEventListener("pageshow", sync);
    return () => window.removeEventListener("pageshow", sync);
  }, [item.id]);

  return (
    <li className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-border py-4 lg:grid-cols-[10rem_minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-6">
      <div className="col-span-2 mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-fg lg:col-span-1 lg:row-span-2 lg:mb-0 lg:flex-col lg:items-start lg:pt-1">
        {item.fuente && (
          <span className="font-medium text-fg-soft">{item.fuente}</span>
        )}
        <span className="flex items-center gap-x-1.5">
          {item.published_at && (
            <>
              <span className="lg:hidden" aria-hidden>
                ·
              </span>
              <time dateTime={item.published_at}>
                {formatRelativeDate(item.published_at)}
              </time>
            </>
          )}
          {isVideo && (
            <>
              <span aria-hidden>·</span>
              <span className="flex items-center gap-1">
                <PlayIcon className="h-3 w-3" />
                Video
              </span>
            </>
          )}
          {read && (
            <>
              <span aria-hidden>·</span>
              <span>Leído</span>
            </>
          )}
        </span>
        {item.categoria && (
          <span
            className={`ml-auto rounded-md border px-2 py-0.5 font-medium lg:ml-0 ${
              CATEGORIA_COLOR[item.categoria]
            }`}
          >
            {CATEGORIA_LABEL[item.categoria]}
          </span>
        )}
      </div>

      <h2
        className={`max-w-3xl text-base font-semibold leading-snug tracking-tight sm:text-lg sm:leading-snug ${
          read ? "text-muted-fg" : "text-fg-strong"
        }`}
      >
        {/* El enlace es solo el titular, pero se puede pulsar toda la fila. */}
        <a
          href={`/noticia/${item.id}`}
          className="decoration-1 underline-offset-4 after:absolute after:-inset-x-2 after:inset-y-0 after:rounded-lg focus:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-fg-strong group-hover:underline"
        >
          {item.titulo}
        </a>
      </h2>

      {showImage && (
        <div className="pointer-events-none relative h-16 w-24 overflow-hidden rounded-lg bg-muted lg:row-span-2 lg:h-[4.5rem] lg:w-32">
          <Image
            src={item.imagen_url!}
            alt=""
            fill
            sizes="128px"
            priority={priority}
            loading={priority ? undefined : "lazy"}
            onError={() => setImgFailed(true)}
            className={`object-cover ${read ? "opacity-60" : ""}`}
          />
        </div>
      )}

      <div className="col-span-2 mt-1.5 lg:col-span-1 lg:col-start-2 lg:mt-1">
        {item.needs_review && (
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertIcon className="h-3.5 w-3.5" />
            Pendiente de revisión
          </p>
        )}
        <p className="line-clamp-2 max-w-[75ch] text-sm leading-relaxed text-muted-fg">
          {item.resumen}
        </p>
        {fuentes.length > 1 && (
          <p className="mt-2 text-sm text-fg-soft">
            <span className="mr-2 whitespace-nowrap rounded bg-primary-soft px-1.5 py-0.5 text-xs font-semibold text-primary-fg">
              {fuentes.length} fuentes
            </span>
            También en {enumeracion.format(nombradas)}
          </p>
        )}
      </div>
    </li>
  );
}
