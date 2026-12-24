import type { Metadata } from "next";

import { Highlight } from "@/components/Highlight";
import { SourceCount } from "@/components/SourceCount";
import { SubscribeForm } from "@/components/SubscribeForm";
import { formatWeekday, nextDigest } from "@/lib/format";
import { nombreFuente } from "@/lib/noticias";
import { fetchDestacadas } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Suscribirse a la newsletter",
  description:
    "Recibe cada lunes lo más útil de la semana para trabajar con IA, en hasta diez historias resumidas.",
  alternates: { canonical: "/suscribirse" },
};

export default async function SuscribirsePage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  // Buttondown vuelve a esta dirección cuando alguien confirma su correo.
  const confirmada = searchParams.status === "confirmed";
  const envio = formatWeekday(nextDigest());
  const destacadas = await fetchDestacadas().catch((err) => {
    console.error("No se pudo preparar la muestra de la newsletter:", err);
    return [];
  });

  return (
    <div className="mx-auto grid max-w-5xl gap-x-16 gap-y-12 sm:py-8 lg:grid-cols-2">
      <div>
        <h1 className="mb-3 text-balance text-3xl font-bold tracking-tight text-fg-strong sm:text-4xl">
          {confirmada ? "Suscripción confirmada" : "Newsletter semanal"}
        </h1>
        {confirmada ? (
          <>
            <p className="mb-8 text-pretty text-lg text-fg-soft">
              El primer correo te llegará el {envio}, por la mañana.
            </p>
            <a href="/" className="btn btn-primary">
              Ver lo último
            </a>
          </>
        ) : (
          <>
            <p className="mb-8 text-pretty text-lg text-fg-soft">
              Cada lunes, un correo con lo más útil de la semana para trabajar
              con IA: hasta diez historias, resumidas. Sin spam, y con un enlace
              para darte de baja en cada envío.
            </p>
            <SubscribeForm />
          </>
        )}
      </div>

      {destacadas.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold tracking-tight text-fg-strong">
            Si saliera hoy, llevaría esto
          </h2>
          <ol className="divide-y divide-border border-y border-border">
            {destacadas.map(({ item, fuentes }) => (
              <li key={item.id}>
                <a href={`/noticia/${item.id}`} className="group block py-3">
                  <span className="line-clamp-2 font-medium leading-snug text-fg underline-offset-2 group-hover:underline">
                    <Highlight text={item.titulo} />
                  </span>
                  <span className="mt-1.5 block text-sm text-muted-fg">
                    {fuentes > 1 && <SourceCount total={fuentes} />}
                    {item.fuente && nombreFuente(item.fuente)}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
