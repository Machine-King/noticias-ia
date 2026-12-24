"use client";

import { useState } from "react";

import { CoverImage } from "@/components/CoverImage";
import { PlayIcon } from "@/components/icons";

/** Portada del video. El reproductor de YouTube, con sus cookies, no se carga
 *  hasta que se pulsa. */
export function VideoPlayer({
  youtubeId,
  titulo,
  imagen,
}: {
  youtubeId: string;
  titulo: string;
  imagen: string | null;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-muted ${
        // Sin foto, como en los videos antiguos, sería un gran recuadro vacío.
        playing || imagen ? "aspect-video" : "h-28"
      }`}
    >
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`}
          title={titulo}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          // El botón pulsado desaparece: el foco sigue en el reproductor.
          ref={(el) => el?.focus()}
        />
      ) : (
        <button
          onClick={() => setPlaying(true)}
          className="group absolute inset-0 flex items-center justify-center -outline-offset-4"
        >
          {imagen && (
            <CoverImage src={imagen} ancho={640} className="!absolute inset-0" />
          )}
          <span className="relative inline-flex min-h-11 items-center gap-2 rounded-lg bg-black/85 px-5 text-sm font-medium text-white transition group-hover:bg-black">
            <PlayIcon className="h-4 w-4" />
            Ver el video
          </span>
        </button>
      )}
    </div>
  );
}
