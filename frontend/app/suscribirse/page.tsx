import type { Metadata } from "next";

import { SubscribeForm } from "@/components/SubscribeForm";

export const metadata: Metadata = {
  title: "Suscribirse a la newsletter",
  description:
    "Recibe cada lunes un resumen con las mejores noticias y videos sobre IA generativa.",
  alternates: { canonical: "/suscribirse" },
};

const STATUS_MESSAGES: Record<
  string,
  { kind: "ok" | "info" | "error"; text: string }
> = {
  confirmed: {
    kind: "ok",
    text: "¡Email confirmado! Recibirás el próximo digest del lunes.",
  },
  already: {
    kind: "info",
    text: "Este email ya estaba confirmado. No tienes que hacer nada más.",
  },
  invalid: {
    kind: "error",
    text:
      "El enlace de confirmación no es válido o ha expirado. Vuelve a suscribirte si lo necesitas.",
  },
  unsubscribed: {
    kind: "ok",
    text:
      "Te has dado de baja correctamente. Si cambias de opinión, puedes volver a suscribirte abajo.",
  },
  unsubscribe_invalid: {
    kind: "error",
    text:
      "El enlace para darse de baja no es válido (puede que ya estés fuera de la lista).",
  },
};

export default function SuscribirsePage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  const status = searchParams.status
    ? STATUS_MESSAGES[searchParams.status]
    : null;

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <span
        className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-3xl"
        aria-hidden
      >
        ✉️
      </span>
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-fg-strong sm:text-4xl">
        Newsletter semanal
      </h1>
      <p className="mb-10 text-muted-fg">
        Cada lunes recibirás un correo con las 5-10 mejores noticias de la
        semana. Sin spam, dos clicks para darte de baja.
      </p>

      {status && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            status.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : status.kind === "error"
              ? "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10 text-red-800 dark:text-red-300"
              : "border-blue-200 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10 text-blue-800 dark:text-blue-300"
          }`}
        >
          {status.text}
        </div>
      )}

      <SubscribeForm />
    </div>
  );
}
