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
  // Next guarda las respuestas y, aunque hayan caducado, enseña la vieja a la
  // primera visita: tras unas horas sin nadie, la portada salía atrasada.
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
  },
});
