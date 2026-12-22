import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Faltan NEXT_PUBLIC_SUPABASE_URL y/o NEXT_PUBLIC_SUPABASE_ANON_KEY"
  );
}

export const supabase = createClient(url, anonKey, {
  auth: { persistSession: false },
});

export type Categoria =
  | "producto"
  | "investigacion"
  | "regulacion"
  | "negocios"
  | "tutorial"
  | "opinion";

export const CATEGORIA_LABEL: Record<Categoria, string> = {
  producto: "Producto",
  investigacion: "Investigación",
  regulacion: "Regulación",
  negocios: "Negocios",
  tutorial: "Tutorial",
  opinion: "Opinión",
};

// Colores pastel light tipo HF/GitHub badges, con variantes dark mode
// (bg semitransparente + texto claro para mantener legibilidad sin
// pasarse de saturación sobre fondo oscuro).
export const CATEGORIA_COLOR: Record<Categoria, string> = {
  producto:
    "bg-blue-50 text-blue-700 border-blue-200 " +
    "dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  investigacion:
    "bg-violet-50 text-violet-700 border-violet-200 " +
    "dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
  regulacion:
    "bg-amber-50 text-amber-800 border-amber-200 " +
    "dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  negocios:
    "bg-emerald-50 text-emerald-700 border-emerald-200 " +
    "dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  tutorial:
    "bg-cyan-50 text-cyan-700 border-cyan-200 " +
    "dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30",
  opinion:
    "bg-pink-50 text-pink-700 border-pink-200 " +
    "dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30",
};

export type Resumen = {
  id: number;
  tipo: "noticia" | "video";
  id_url: string;
  url_canonica: string | null;
  titulo: string;
  resumen: string;
  fuente: string | null;
  autor: string | null;
  imagen_url: string | null;
  categoria: Categoria | null;
  lang: string | null;
  cluster_id: number | null;
  needs_review: boolean;
  published_at: string | null;
  created_at: string;
};

export type ResumenWithSimilarity = Resumen & { similarity?: number };
