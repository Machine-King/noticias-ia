import type { MetadataRoute } from "next";

import { supabase } from "@/lib/supabase";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://noticias-ia.example.com";

// Un mapa guardado una hora: las consultas van sin caché (lib/supabase.ts).
export const dynamic = "force-static";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { data } = await supabase
    .from("resumenes")
    .select("id, published_at, created_at")
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(2000);

  const items: MetadataRoute.Sitemap = (data ?? []).map((row) => ({
    url: `${SITE_URL}/noticia/${row.id}`,
    lastModified: row.published_at ?? row.created_at,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 1,
    },
    { url: `${SITE_URL}/como-funciona` },
    { url: `${SITE_URL}/suscribirse` },
    { url: `${SITE_URL}/privacidad` },
    ...items,
  ];
}
