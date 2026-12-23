import { CATEGORIA_LABEL, nombreFuente } from "@/lib/noticias";
import { fetchResumenes } from "@/lib/queries";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

export const dynamic = "force-dynamic";

/** RSS con las últimas historias. */
export async function GET() {
  const { rows } = await fetchResumenes({ pageSize: 40 });

  const items = rows.map((r) => {
    const url = `${SITE_URL}/noticia/${r.id}`;
    const fuente = r.fuente ? ` (${nombreFuente(r.fuente)})` : "";
    return `
    <item>
      <title>${escape(r.titulo + fuente)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${new Date(r.published_at ?? r.created_at).toUTCString()}</pubDate>${
        r.categoria
          ? `\n      <category>${CATEGORIA_LABEL[r.categoria]}</category>`
          : ""
      }
      <description>${escape(r.resumen)}</description>
    </item>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Noticias IA</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>La actualidad de la IA generativa, resumida</description>
    <language>es</language>${items.join("")}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      // La red de Vercel sirve la misma copia durante media hora.
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
    },
  });
}

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    // Caracteres de control: no caben en un XML y harían fallar a todo el lector.
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
}
