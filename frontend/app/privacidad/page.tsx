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
          Al suscribirte guardamos tu correo, la fecha, la dirección IP desde la
          que te apuntas y el país que se deduce de ella. Con esos datos se
          calcula también el riesgo de que el alta sea falsa. Los usamos solo
          para eso y para enviarte los correos del alta y la newsletter, con tu
          consentimiento. Si no confirmas el alta, no te la enviamos.
        </p>
        <p>
          Puedes darte de baja cuando quieras con el enlace que hay al final de
          cada newsletter. Dejamos de escribirte y tu correo queda marcado como
          baja.
        </p>
        {/* Buttondown guarda un mes cada petición a su API, con lo que se le manda. */}
        <p>
          Guardamos estos datos mientras sigas en la lista. Si no confirmas el
          alta o te das de baja, los borramos al cabo de un mes. Para que lo
          hagamos antes, escríbenos. Aun así, el servicio que guarda la lista
          conserva el registro de tu alta, con tu correo y tu dirección IP, hasta
          un mes después de apuntarte. En las copias de seguridad tardan hasta dos
          días más en desaparecer.
        </p>
      </Apartado>

      <Apartado titulo="Con quién compartimos tu correo">
        <p>
          Solo con dos servicios: Vercel, que aloja esta web y recibe lo que
          escribes en el formulario, y Buttondown, que guarda la lista y envía
          los correos.
        </p>
        {/* El acuerdo de Vercel con esas cláusulas no cubre su plan gratuito. */}
        <p>
          Los dos están en Estados Unidos. Buttondown se compromete a proteger tus
          datos con las cláusulas de la Comisión Europea, incluidas en su{" "}
          <Enlace href="https://buttondown.com/legal/data-processing-agreement">
            acuerdo de tratamiento de datos
          </Enlace>
          . Vercel forma parte del{" "}
          <Enlace href="https://vercel.com/legal/privacy-notice">
            Marco de Privacidad de Datos
          </Enlace>{" "}
          entre la Unión Europea y Estados Unidos.
        </p>
        <p>No medimos si abres los correos ni qué enlaces pulsas.</p>
      </Apartado>

      <Apartado titulo="Tus visitas">
        <p>
          La web está alojada en Vercel, que para enseñártela recibe tu dirección
          IP y la página que pides, con lo que hayas buscado. También cuenta las
          visitas, sin cookies y con un código anónimo que se descarta a las 24
          horas. En ese recuento quedan la página, la web de la que vienes, tu
          ciudad aproximada, el navegador y el dispositivo, pero no lo que buscas.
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
