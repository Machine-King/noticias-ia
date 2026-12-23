"use client";

import Image from "next/image";
import { useState } from "react";

/** Imagen de la noticia. Si el medio la ha quitado, desaparece con su hueco. */
export function CoverImage({
  src,
  sizes,
  priority = false,
  className = "",
}: {
  src: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className={`relative overflow-hidden bg-muted ${className}`}>
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        onError={() => setFailed(true)}
        className="object-cover"
      />
    </div>
  );
}
