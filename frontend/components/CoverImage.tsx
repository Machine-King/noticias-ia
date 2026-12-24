"use client";

import Image from "next/image";
import { useState } from "react";

/** Imagen de la noticia, reducida por Vercel. Si Vercel no puede, como cuando se
 *  acaban las gratuitas del mes, el navegador pide la original al medio. Si
 *  tampoco carga, desaparece con su hueco. */
export function CoverImage({
  src,
  ancho,
  priority = false,
  className = "",
}: {
  src: string;
  /** El mismo en todas las pantallas: Vercel cuenta cada ancho como otra foto
   *  (next.config.mjs). */
  ancho: 256 | 640;
  priority?: boolean;
  className?: string;
}) {
  const [origen, setOrigen] = useState<"vercel" | "medio" | null>("vercel");
  if (!origen) return null;
  return (
    <div className={`relative overflow-hidden bg-muted ${className}`}>
      <Image
        src={
          origen === "vercel"
            ? `/_next/image?url=${encodeURIComponent(src)}&w=${ancho}&q=75`
            : src
        }
        unoptimized
        alt=""
        fill
        priority={priority}
        // Que el medio no sepa desde qué web se la piden, como dice /privacidad.
        referrerPolicy="no-referrer"
        onError={() => setOrigen(origen === "vercel" ? "medio" : null)}
        className="object-cover"
      />
    </div>
  );
}
