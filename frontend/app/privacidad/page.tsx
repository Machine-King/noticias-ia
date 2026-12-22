import type { Metadata } from "next";
import type { ReactNode } from "react";

import { RESPONSABLE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacidad",
  description:
    "Qué datos guarda Noticias IA, para qué los usa y cómo borrarlos.",
  alternates: { canonical: "/privacidad" },
};

export default function PrivacidadPage() {
  return (
    <article className="mx-auto max-w-[65ch] leading-relaxed text-fg">
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-fg-strong sm:text-4xl">
        Privacidad
      </h1>
      <p>
        Puedes leer Noticias IA sin registrarte. Solo guardamos tu correo si te
        suscribes a la newsletter.
      </p>
      <p className="mt-3">
        El responsable de tus datos es {RESPONSABLE.nombre}. Puedes escribirle a{" "}
        <Enlace href={`mailto:${RESPONSABLE.email}`}>
          {RESPONSABLE.email}
        </Enlace>
        .
      </p>

      <Apartado titulo="Tu correo">
        <p>
          Al suscribirte guardamos tu correo, la fecha y la dirección IP desde
          la que te apuntas, que sirve para frenar altas falsas. Los usamos solo
          para enviarte la newsletter y su correo de confirmación, con tu
          consentimiento. Si no confirmas el alta, no te la enviamos.
        </p>
        <p>
          Puedes darte de baja cuando quieras con el enlace que hay al final de
          cada newsletter. Dejamos de escribirte y tu correo queda marcado como
          baja. Si quieres que lo borremos del todo, escríbenos.
        </p>
      </Apartado>

      <Apartado titulo="Con quién compartimos tu correo">
        <p>
          Solo con Buttondown, el servicio que guarda la lista y envía los
          correos. Está en Estados Unidos y se compromete a proteger tus datos
          con las cláusulas de la Comisión Europea, incluidas en su{" "}
          <Enlace href="https://buttondown.com/legal/data-processing-agreement">
            acuerdo de tratamiento de datos
          </Enlace>
          .
        </p>
        <p>No medimos si abres los correos ni qué enlaces pulsas.</p>
      </Apartado>

      <Apartado titulo="Tus visitas">
        <p>
          La web está alojada en Vercel, que también cuenta las visitas. Lo hace
          sin cookies y con un código anónimo que se descarta a las 24 horas.
        </p>
        <p>
          El tema claro u oscuro y las noticias que ya has abierto se guardan en
          tu navegador, y no salen de él.
        </p>
        <p>
          Las páginas de video cargan el reproductor de YouTube, que puede usar
          sus propias cookies. Se rigen por la{" "}
          <Enlace href="https://policies.google.com/privacy?hl=es">
            política de privacidad de Google
          </Enlace>
          .
        </p>
      </Apartado>

      <Apartado titulo="Tus derechos">
        <p>
          Puedes pedir una copia de tus datos, corregirlos, borrarlos o
          llevártelos a otro servicio, y también limitar su uso u oponerte a él.
          Escribe a {RESPONSABLE.email}.
        </p>
        <p>
          Si crees que no los hemos respetado, puedes reclamar ante la{" "}
          <Enlace href="https://www.aepd.es">
            Agencia Española de Protección de Datos
          </Enlace>
          .
        </p>
      </Apartado>
    </article>
  );
}

function Apartado({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-fg-strong">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Enlace({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="underline underline-offset-2 hover:text-fg-strong"
    >
      {children}
    </a>
  );
}
