import type { Metadata } from "next";

import { SubscribeForm } from "@/components/SubscribeForm";

export const metadata: Metadata = {
  title: "Suscribirse a la newsletter",
  description:
    "Recibe cada lunes un resumen con las mejores noticias y videos sobre IA generativa.",
  alternates: { canonical: "/suscribirse" },
};

export default function SuscribirsePage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-fg-strong sm:text-4xl">
        Newsletter semanal
      </h1>
      <p className="mb-10 text-muted-fg">
        Cada lunes recibirás un correo con las 5-10 mejores noticias de la
        semana. Sin spam, dos clicks para darte de baja.
      </p>

      {/* Buttondown vuelve a esta dirección cuando alguien confirma su correo. */}
      {searchParams.status === "confirmed" && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          ¡Email confirmado! Recibirás el próximo digest del lunes.
        </div>
      )}

      <SubscribeForm />
    </div>
  );
}
