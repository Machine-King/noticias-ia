import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Apartado, Enlace, Prose } from "@/components/Prose";
import { ShortcutsSwitch } from "@/components/ShortcutsSwitch";
import { nombreFuente } from "@/lib/noticias";
import { fetchFuentesRecientes } from "@/lib/queries";
import { RESPONSABLE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cómo funciona",
  description:
    "De dónde salen las noticias, cómo se resumen y se eligen con IA, y quién hace Noticias IA.",
  alternates: { canonical: "/como-funciona" },
};

// La lista de fuentes se renueva una vez al día.
export const dynamic = "force-static";
export const revalidate = 86400;

export default async function ComoFuncionaPage() {
  // Sin la lista, el resto de la página sigue valiendo.
  const fuentes = await fetchFuentesRecientes().catch((err) => {
    console.error("No se pudieron leer las fuentes:", err);
    return { medios: [], canales: [] };
  });

  return (
    <Prose titulo="Cómo funciona">
      <p>
        Noticias IA reúne lo que se publica sobre inteligencia artificial
        generativa, lo resume en español y junta en una sola historia lo que
        cuentan varios medios.
      </p>

      <Apartado titulo="De dónde salen las noticias">
        <p>
          Un programa revisa los medios varias veces al día y los canales de
          YouTube, una. Solo entra lo que trata sobre todo de IA.
        </p>
        {fuentes.medios.length > 0 && (
          <p>En el último mes han entrado noticias de {listar(fuentes.medios)}.</p>
        )}
        {fuentes.canales.length > 0 && (
          <p>Y videos de {listar(fuentes.canales)}.</p>
        )}
      </Apartado>

      <Apartado titulo="Cómo se resumen">
        <p>
          Un modelo de IA abierto, normalmente GPT-OSS 120B, lee el artículo o la
          transcripción del video, escribe un resumen de entre 80 y 150 palabras
          y elige la categoría.
        </p>
        <p>
          De los textos largos solo lee el principio, unas 2.000 palabras. Si un
          video no tiene transcripción, se basa en su descripción.
        </p>
        <p>
          <b>Ninguna persona revisa los resúmenes antes de publicarlos.</b> Si el
          modelo ha tenido que deducir algo, o el original era ambiguo, la noticia
          lleva el aviso “Compruébalo en la fuente”. Aun sin aviso puede haber
          errores: antes de citar un dato, léelo en el original, que está enlazado
          en cada noticia.
        </p>
      </Apartado>

      <Apartado titulo="Cómo se agrupan">
        <p>
          Cuando varios medios publican textos muy parecidos en la misma semana,
          la lista enseña el más reciente y dice quién más lo cuenta. La
          comparación es automática, así que a veces une noticias que no son la
          misma.
        </p>
      </Apartado>

      <Apartado id="utiles" titulo="Cómo se elige lo más útil">
        <p>
          La portada abre con hasta cinco historias de los dos últimos días que
          pueden servir a quien trabaja con IA. Primero va la que más medios
          cuentan, si no viene de días atrás; después, las más recientes.
        </p>
        <p>
          Las demás útiles llevan la marca “Útil” en la lista, y el filtro “Lo útil”
          las enseña todas juntas. Solo se marcan las más claras, así que una
          historia sin marca también puede servirte. No se marcan las de opinión ni
          las anteriores a mediados de diciembre de 2026.
        </p>
        <p>
          Las eligen dos modelos de IA abiertos a partir de 100 noticias que quien
          lleva la web marcó a mano como útiles o no. Es una predicción y a veces
          falla, por eso no se esconde nada: el resto sigue debajo, por fecha.
        </p>
        <p>
          La <Enlace href="/suscribirse">newsletter</Enlace> de los lunes elige
          igual entre lo de toda la semana: hasta diez historias, primero las que
          más medios cuentan.
        </p>
      </Apartado>

      <Apartado titulo="Cómo seguirlo">
        <p>
          Puedes recibir los lunes la{" "}
          <Enlace href="/suscribirse">newsletter</Enlace>, con lo más útil de la
          semana, o añadir el <Enlace href="/feed.xml">RSS</Enlace> a tu lector.
        </p>
      </Apartado>

      <Apartado titulo="Atajos de teclado">
        <p>
          En la lista de noticias, <Tecla>/</Tecla> lleva al buscador,{" "}
          <Tecla>j</Tecla> a la noticia siguiente y <Tecla>k</Tecla> a la anterior.
        </p>
        <ShortcutsSwitch />
      </Apartado>

      <Apartado titulo="Quién lo hace">
        <p>
          {RESPONSABLE.nombre}. Si ves un error o quieres proponer una fuente,
          escribe a{" "}
          <Enlace href={`mailto:${RESPONSABLE.email}`}>{RESPONSABLE.email}</Enlace>.
        </p>
      </Apartado>
    </Prose>
  );
}

function listar(fuentes: string[]): string {
  return new Intl.ListFormat("es").format(fuentes.map(nombreFuente));
}

function Tecla({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-field px-1.5 py-0.5 font-mono text-sm">
      {children}
    </kbd>
  );
}
