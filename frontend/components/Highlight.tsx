import type { ReactNode } from "react";

import { normalizar } from "@/lib/busqueda";

/** Un texto con las palabras buscadas marcadas. */
export function Highlight({
  text,
  pattern,
}: {
  text: string;
  pattern: RegExp | null;
}) {
  if (!pattern) return <>{text}</>;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const { index, 0: match } of normalizar(text).matchAll(pattern)) {
    parts.push(
      text.slice(end, index),
      <mark key={index}>{text.slice(index, index + match.length)}</mark>
    );
    end = index + match.length;
  }
  return (
    <>
      {parts}
      {text.slice(end)}
    </>
  );
}
