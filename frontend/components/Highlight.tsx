import { Fragment, type ReactNode } from "react";

import { normalizar } from "@/lib/busqueda";

const CON_GUION = /([\p{L}\d.]+(?:-[\p{L}\d.]+)+)/u;

/** El texto de una noticia, con las palabras buscadas marcadas. Los nombres como
 *  «GPT-6.2» no se parten: Chrome y Safari los cortan por el guion entre líneas. */
export function Highlight({
  text,
  pattern = null,
}: {
  text: string;
  pattern?: RegExp | null;
}) {
  return (
    <>
      {text.split(CON_GUION).map((trozo, i) =>
        // Los impares llevan guion. Los muy largos sí se parten: en el móvil no
        // cabrían en una línea.
        i % 2 && /\d/.test(trozo) && trozo.length <= 16 ? (
          <span key={i} className="whitespace-nowrap">
            {marcar(trozo, pattern)}
          </span>
        ) : (
          <Fragment key={i}>{marcar(trozo, pattern)}</Fragment>
        )
      )}
    </>
  );
}

function marcar(text: string, pattern: RegExp | null): ReactNode {
  if (!pattern) return text;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const { index, 0: match } of normalizar(text).matchAll(pattern)) {
    parts.push(
      text.slice(end, index),
      <mark key={index}>{text.slice(index, index + match.length)}</mark>
    );
    end = index + match.length;
  }
  return [...parts, text.slice(end)];
}
