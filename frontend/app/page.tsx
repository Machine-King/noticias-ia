import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Filters } from "@/components/Filters";
import { CloseIcon } from "@/components/icons";
import { ListLink, RetryButton } from "@/components/ListLink";
import { ListStatus } from "@/components/ListStatus";
import {
  NewsList,
  type Destacada,
  type Dia,
  type Noticia,
} from "@/components/NewsList";
import { Pagination } from "@/components/Pagination";
import { formatDay, formatRelativeDate } from "@/lib/format";
import {
  CATEGORIA_LABEL,
  CATEGORIAS,
  listHref,
  mismaHistoria,
  mismoTema,
  nombreFuente,
  POR_PAGINA,
  type Filtros,
  type Resumen,
} from "@/lib/noticias";
import { contarOpciones } from "@/lib/opciones";
import {
  collapseClusters,
  fetchCatalogo,
  fetchCoberturas,
  fetchEntradas,
  fetchMarcadas,
  fetchResumenes,
  fetchUtiles,
} from "@/lib/queries";
import { searchSemanticServer } from "@/lib/semantic";

type SearchParams = Record<string, string | string[] | undefined>;

const TIPO_LABEL = { noticia: "Noticias", video: "Videos" };

/** Historias que abren la portada, contando la principal. */
const DESTACADAS = 5;

function leer(searchParams: SearchParams): { filtros: Filtros; page: number } {
  // Un parámetro repetido llega como lista: vale el primero.
  const uno = (clave: string) => [searchParams[clave]].flat()[0]?.trim();
  const tipo = uno("tipo");
  const categoria = uno("categoria");
  return {
    filtros: {
      tipo: tipo === "video" || tipo === "noticia" ? tipo : undefined,
      fuente: uno("fuente") || undefined,
      categoria: CATEGORIAS.find((c) => c === categoria),
      util: uno("util") === "1" ? "1" : undefined,
      q: uno("q") || undefined,
    },
    page: Math.max(1, parseInt(uno("page") ?? "1", 10) || 1),
  };
}

/** Los filtros puestos, con su nombre para quien lee. */
function describir({ tipo, fuente, categoria, util, q }: Filtros) {
  const nombres: [keyof Filtros, string | undefined][] = [
    ["q", q && `“${q}”`],
    ["tipo", tipo && TIPO_LABEL[tipo]],
    ["util", util && "Lo útil"],
    ["categoria", categoria && CATEGORIA_LABEL[categoria]],
    ["fuente", fuente && nombreFuente(fuente)],
  ];
  return nombres.flatMap(([clave, nombre]) => (nombre ? { clave, nombre } : []));
}

export function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Metadata {
  const { filtros, page } = leer(searchParams);
  const puestos = describir(filtros).map((f) => f.nombre);
  const title = [...puestos, page > 1 && `Página ${page}`]
    .filter(Boolean)
    .join(" · ");
  return {
    // La plantilla de layout.tsx no vale aquí: es de la misma carpeta.
    ...(title && { title: `${title} · Noticias IA` }),
    // Las páginas 2, 3… traen otras noticias: sin canonical, cada una cuenta por
    // sí misma. Los filtros y las búsquedas son vistas de la portada.
    ...((page === 1 || puestos.length > 0) && { alternates: { canonical: "/" } }),
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { filtros, page } = leer(searchParams);
  const { q } = filtros;
  const enPortada = page === 1 && describir(filtros).length === 0;

  const [lista, catalogo, entradas, utiles] = await Promise.all([
    fetchResumenes({ ...filtros, page, pageSize: POR_PAGINA }).catch((err) => {
      // Se avisa en el sitio de la lista, sin perder el buscador ni los filtros.
      console.error("No se pudo leer la lista:", err);
      return null;
    }),
    fetchCatalogo(Boolean(filtros.util)),
    q ? null : fetchEntradas(filtros),
    enPortada ? fetchUtiles() : [],
  ]);

  // Una página que ya no existe: a la última que hay.
  if (lista?.rows.length === 0 && page > 1) {
    const { count } = await fetchResumenes({ ...filtros, pageSize: 1 });
    redirect(listHref(filtros, Math.ceil(count / POR_PAGINA)));
  }

  let rows = lista?.rows ?? [];
  // Si nada contiene lo buscado, se enseña lo más parecido por tema. Entre lo útil
  // no: es tan poco que lo parecido hablaría de otra cosa.
  let parecidas = false;
  if (lista && q && rows.length === 0 && !filtros.util) {
    rows = collapseClusters(await searchSemanticServer(q, POR_PAGINA, filtros));
    parecidas = rows.length > 0;
  }

  const [coberturas, marcadas] = await Promise.all([
    fetchCoberturas([...utiles, ...rows]),
    // Con el filtro lo son todas: la marca no diría nada.
    filtros.util ? undefined : fetchMarcadas(rows),
  ]);
  const conCobertura = (item: Resumen): Destacada => ({
    item,
    otras: coberturas.get(item.id),
  });
  const noticias: Noticia[] = rows.map((item, i) => ({
    ...conCobertura(item),
    util: marcadas?.has(item.id),
    puesto: (page - 1) * POR_PAGINA + i,
  }));
  const candidatas = utiles.map(conCobertura);
  // Si no hay ninguna útil, abre la más contada de toda la lista. Si las hay pero
  // ninguna la cuentan varios medios, la más reciente: la portada necesita que una
  // noticia mande sobre las demás.
  const lead = enPortada
    ? elegirPrincipal(candidatas.length > 0 ? candidatas : noticias) ?? candidatas[0]
    : undefined;
  const destacadas = elegirDestacadas(candidatas, lead);
  const arriba = lead ? [lead, ...destacadas] : destacadas;
  const resto = noticias.filter(
    (n) => !arriba.some((d) => mismaHistoria(d.item, n.item))
  );

  return (
    <>
      <section className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-xl font-bold tracking-tight text-fg-strong sm:text-2xl">
          Lo último en IA generativa
        </h1>
        {page === 1 && (
          <p className="text-pretty text-sm text-muted-fg">
            {filtros.util
              ? "Las historias que más pueden servir a quien trabaja con IA, desde mediados de diciembre de 2026."
              : "Resúmenes automáticos de noticias y videos de las principales fuentes, agrupados por historia."}{" "}
            <a
              href={`/como-funciona${filtros.util ? "#utiles" : ""}`}
              className="link text-fg-soft"
            >
              {filtros.util ? "Cómo se eligen" : "Cómo funciona"}
            </a>
          </p>
        )}
      </section>

      <Filters
        opciones={contarOpciones(catalogo.filas, filtros)}
        active={filtros}
        estado={
          !lista ? (
            "La lista no ha cargado."
          ) : q ? (
            contarResultados(q, lista.count, parecidas ? rows.length : 0)
          ) : (
            <ListStatus
              total={lista.count}
              actualizado={formatRelativeDate(catalogo.actualizado)}
              entradas={entradas}
              filtros={filtros}
              page={page}
            />
          )
        }
      >
        {parecidas && <SinCoincidencias filtros={filtros} />}

        {!lista ? (
          <Aviso titulo="No hemos podido cargar las noticias">
            <p>Suele ser algo pasajero. Prueba otra vez en un momento.</p>
            <RetryButton />
          </Aviso>
        ) : rows.length === 0 ? (
          <SinResultados filtros={filtros} />
        ) : (
          <NewsList
            lead={lead}
            destacadas={destacadas}
            dias={
              parecidas
                ? [{ rotulo: "Historias de temas parecidos", noticias: resto }]
                : agruparPorDia(resto)
            }
            q={q}
            page={page}
            entradas={entradas}
          />
        )}

        {lista && !parecidas && (
          <Pagination
            page={page}
            totalPages={Math.ceil(lista.count / POR_PAGINA)}
            filtros={filtros}
          />
        )}
      </Filters>
    </>
  );
}

/** «1 resultado para “chatgpt”», «0 resultados para “xyz” · 14 de temas parecidos» */
function contarResultados(q: string, total: number, parecidas: number): string {
  const texto = `${total.toLocaleString("es-ES")} resultado${total === 1 ? "" : "s"} para “${q}”`;
  return parecidas ? `${texto} · ${parecidas} de temas parecidos` : texto;
}

/** De las historias dadas, la que más medios han contado en dos días. Tienen que
 *  ser la mayoría de los que la cuentan: si no, es de hace días y solo la trae
 *  arriba un texto suelto. */
function elegirPrincipal(noticias: Destacada[]): Destacada | undefined {
  const desde = Date.now() - 48 * 3600 * 1000;
  let elegida: Destacada | undefined;
  let max = 0;
  for (const noticia of noticias) {
    const { item, otras } = noticia;
    if (!otras || item.needs_review) continue;
    const textos = [item, ...otras];
    const recientes = textos.filter((t) => Date.parse(t.published_at!) >= desde).length;
    if (recientes > max && recientes > textos.length / 2) {
      elegida = noticia;
      max = recientes;
    }
  }
  return elegida;
}

/** Las útiles más recientes que acompañan a la principal, cada una de un tema. */
function elegirDestacadas(utiles: Destacada[], lead?: Destacada): Destacada[] {
  const elegidas = lead ? [lead] : [];
  for (const util of utiles) {
    if (elegidas.length === DESTACADAS) break;
    if (!elegidas.some((e) => mismoTema(e.item, util.item))) elegidas.push(util);
  }
  return elegidas.slice(lead ? 1 : 0);
}

function agruparPorDia(noticias: Noticia[]): Dia[] {
  const dias = new Map<string, Noticia[]>();
  for (const noticia of noticias) {
    const { published_at } = noticia.item;
    const rotulo = published_at ? formatDay(published_at) : "Sin fecha";
    dias.set(rotulo, [...(dias.get(rotulo) ?? []), noticia]);
  }
  // Con menos de dos noticias por día habría casi tantos rótulos como noticias.
  if (noticias.length < dias.size * 2) return [{ noticias }];
  return [...dias].map(([rotulo, noticias]) => ({ rotulo, noticias }));
}

/** Encima de las historias parecidas, para que no pasen por resultados. */
function SinCoincidencias({ filtros }: { filtros: Filtros }) {
  const { q } = filtros;
  const hayMas = describir(filtros).length > 1;
  return (
    <Aviso
      titulo={`${hayMas ? "Con estos filtros, nada" : "Nada"} contiene “${q}”`}
      breve
    >
      <p className="max-w-[55ch] text-pretty">
        Prueba con otras palabras. Las historias de abajo solo se parecen por el
        tema y pueden hablar de otra cosa.
      </p>
      {hayMas && (
        <ListLink href={listHref({ q })} className="btn btn-secondary mt-2">
          Buscar sin filtros
        </ListLink>
      )}
    </Aviso>
  );
}

function SinResultados({ filtros }: { filtros: Filtros }) {
  const puestos = describir(filtros);

  // Con un solo filtro, quitarlo es volver a verlo todo.
  if (puestos.length === 1) {
    return (
      <Aviso titulo={`No hay nada sobre ${puestos[0].nombre}`}>
        <p>
          {filtros.q
            ? "Tampoco hemos encontrado historias parecidas. Prueba con otras palabras."
            : "Todavía no hemos publicado ninguna historia."}
        </p>
        <ListLink href="/" className="btn btn-secondary">
          Ver todas las historias
        </ListLink>
      </Aviso>
    );
  }

  return (
    <Aviso titulo="No hay nada con todos estos filtros">
      <p>Quita alguno para ver más historias:</p>
      <ul role="list" className="flex flex-wrap justify-center gap-2">
        {puestos.map(({ clave, nombre }) => (
          <li key={clave} className="min-w-0">
            <ListLink
              href={listHref({ ...filtros, [clave]: undefined })}
              className="btn btn-secondary max-w-full px-4"
            >
              <CloseIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="sr-only">Quitar</span>
              <span className="min-w-0 truncate">{nombre}</span>
            </ListLink>
          </li>
        ))}
      </ul>
    </Aviso>
  );
}

function Aviso({
  titulo,
  breve = false,
  children,
}: {
  titulo: string;
  /** Con una lista debajo, que no quede fuera de la pantalla. */
  breve?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col items-center border-y border-border text-center text-fg-soft ${
        breve ? "mb-8 gap-2 py-7" : "gap-4 py-16"
      }`}
    >
      <h2 className="max-w-prose text-balance text-lg font-semibold text-fg-strong [overflow-wrap:anywhere]">
        {titulo}
      </h2>
      {children}
    </div>
  );
}
