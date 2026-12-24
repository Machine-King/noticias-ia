import type { Metadata } from "next";

import { Apartado, Enlace, Prose } from "@/components/Prose";
import { RESPONSABLE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacidad",
  description:
    "Qué datos guarda Noticias IA, para qué los usa y cómo borrarlos.",
  alternates: { canonical: "/privacidad" },
};

export default function PrivacidadPage() {
  return (
    <Prose titulo="Privacidad">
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
          El tema claro u oscuro, si usas los atajos de teclado, las noticias que
          ya has abierto y la fecha de tu última visita se guardan en tu
          navegador, y no salen de él.
        </p>
        <p>
          Las fotos son del medio que da la noticia o, en los videos, de YouTube.
          Vercel las descarga y las ves desde esta web, sin que ellos lo sepan.
          Cuando Vercel no puede, tu navegador se las pide a ellos, que reciben lo
          mismo que si entraras en su web, como tu dirección IP, pero no saben que
          vienes de esta.
        </p>
        <p>
          Los videos son de YouTube. Su reproductor no se carga hasta que lo
          pulsas y, a partir de ahí, puede guardar datos en tu navegador según la{" "}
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
    </Prose>
  );
}
