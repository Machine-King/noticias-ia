"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { formatRelativeDate, isFresh } from "@/lib/format";
import { isRead } from "@/lib/readState";
import {
  CATEGORIA_COLOR,
  CATEGORIA_LABEL,
  type Resumen,
} from "@/lib/supabase";

export function NewsCard({
  item,
  priority = false,
}: {
  item: Resumen;
  priority?: boolean;
}) {
  const isVideo = item.tipo === "video";
  const fresh = isFresh(item.published_at);
  const [imgFailed, setImgFailed] = useState(false);
  const [read, setRead] = useState(false);
  const showImage = !!item.imagen_url && !imgFailed;

  useEffect(() => {
    const sync = () => setRead(isRead(item.id));
    sync();
    // Al volver de la ficha, el navegador puede restaurar esta página tal
    // como estaba, sin montar de nuevo la tarjeta.
    window.addEventListener("pageshow", sync);
    return () => window.removeEventListener("pageshow", sync);
  }, [item.id]);

  return (
    <a
      href={`/noticia/${item.id}`}
      className={`group flex flex-col overflow-hidden rounded-xl border border-border bg-bg shadow-card transition hover:border-muted-fg/30 hover:shadow-card-hover ${
        read ? "opacity-70 hover:opacity-100" : ""
      }`}
    >
      <div className="relative aspect-video overflow-hidden bg-muted">
        {showImage ? (
          <Image
            src={item.imagen_url!}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            priority={priority}
            loading={priority ? undefined : "lazy"}
            onError={() => setImgFailed(true)}
            className="object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-muted to-border">
            <span className="select-none text-5xl font-bold text-muted-fg/40">
              {(item.fuente ?? "·")[0]?.toUpperCase()}
            </span>
          </div>
        )}
        {isVideo && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-bg/95 px-2 py-1 text-[11px] font-medium text-fg-soft shadow-sm">
            <span aria-hidden>▶</span> Video
          </span>
        )}
        {fresh && (
          <span className="absolute right-3 top-3 rounded-md bg-primary-soft px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary-fg">
            Nuevo
          </span>
        )}
        {read && (
          <span className="absolute bottom-3 right-3 rounded-md bg-bg/95 px-2 py-0.5 text-[10px] text-muted-fg shadow-sm">
            Leído
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-fg">
          {item.fuente && (
            <span className="font-medium text-fg-soft">{item.fuente}</span>
          )}
          {item.published_at && <span>·</span>}
          {item.published_at && (
            <span>{formatRelativeDate(item.published_at)}</span>
          )}
          {item.categoria && (
            <span
              className={`ml-auto rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                CATEGORIA_COLOR[item.categoria]
              }`}
            >
              {CATEGORIA_LABEL[item.categoria]}
            </span>
          )}
        </div>
        <h3 className="mb-2 line-clamp-2 text-[17px] font-semibold leading-snug tracking-tight text-fg-strong group-hover:text-fg-soft">
          {item.titulo}
        </h3>
        <p className="line-clamp-3 text-[14px] leading-relaxed text-muted-fg">
          {item.resumen}
        </p>
        {item.needs_review && (
          <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
            ⚠ Pendiente de revisión
          </span>
        )}
      </div>
    </a>
  );
}
