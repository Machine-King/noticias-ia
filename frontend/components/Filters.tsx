"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { ChevronDownIcon, CloseIcon } from "@/components/icons";
import { ListNavigation } from "@/components/ListLink";
import { listHref, type Categoria, type Filtros } from "@/lib/noticias";
import type { Opcion, Opciones } from "@/lib/opciones";

type Props = {
  opciones: Opciones;
  active: Filtros;
  /** Qué hay en la lista: «9 resultados para “chatgpt”». */
  estado: ReactNode;
  /** La lista. Se atenúa mientras llegan los resultados nuevos. */
  children: ReactNode;
};

const TIPOS = [
  { value: undefined, label: "Todo" },
  { value: "noticia", label: "Noticias" },
  { value: "video", label: "Videos" },
] as const;

// Lo elegido se ve igual en los botones y en los desplegables: marcado en amarillo.
// El negro es solo para la acción, «Buscar».
const CONTROL = "h-11 border transition lg:h-10";
const ELEGIDO = "z-[1] border-fg-strong bg-primary-soft text-primary-fg dark:border-primary-soft";
const LIBRE = "border-field bg-bg text-fg-soft hover:bg-muted hover:text-fg-strong";

export function Filters({ opciones, active, estado, children }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pedido, setPedido] = useState(active);
  const [tarda, setTarda] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const linea = useRef<HTMLParagraphElement>(null);
  const fila = useRef<HTMLDivElement>(null);
  const enviada = useRef(active.q ?? "");
  const enfocar = useRef(false);

  // Mientras carga, los controles muestran lo que se acaba de pedir.
  const visto = isPending ? pedido : active;

  // El campo muestra la búsqueda aplicada también al volver atrás. Si la ha
  // enviado este formulario no se toca: puede que se siga escribiendo.
  useEffect(() => {
    const q = active.q ?? "";
    if (isPending || q === enviada.current) return;
    enviada.current = q;
    if (campo.current) campo.current.value = q;
  }, [active.q, isPending]);

  // En el móvil la fila de filtros se desliza: el desplegable elegido no puede
  // quedar fuera de la vista. No vale scrollIntoView, que movería también la página.
  useEffect(() => {
    const caja = fila.current;
    const elegido = [...(caja?.querySelectorAll("select") ?? [])].filter((s) => s.value).pop();
    if (!caja || !elegido) return;
    const sobra = elegido.getBoundingClientRect().right + 16 - caja.getBoundingClientRect().right;
    if (sobra > 0) caja.scrollLeft += sobra;
  }, [active.categoria, active.fuente]);

  // Si nada coincide, la búsqueda por tema puede tardar varios segundos.
  useEffect(() => {
    if (!isPending) return;
    const id = setTimeout(() => setTarda(true), 1000);
    return () => {
      clearTimeout(id);
      setTarda(false);
    };
  }, [isPending]);

  // El enlace pulsado en la lista ya no está: el foco pasa a decir qué hay.
  useEffect(() => {
    if (isPending || !enfocar.current) return;
    enfocar.current = false;
    linea.current?.focus({ preventScroll: true });
  }, [isPending]);

  /** Para los enlaces de la lista: otra página, o la misma otra vez. */
  const navegar = useCallback(
    (href?: string) => {
      // Si va a un punto de la lista, el foco lo lleva allí Next.
      enfocar.current = !href?.includes("#");
      setPedido(active);
      startTransition(() => (href ? router.push(href) : router.refresh()));
    },
    [active, router]
  );

  function pedir(filtros: Filtros) {
    enviada.current = filtros.q ?? "";
    setPedido(filtros);
    startTransition(() => router.push(listHref(filtros)));
  }

  // Lo escrito en el campo cuenta con cualquier filtro, aunque no se haya
  // pulsado «Buscar»: si no, quedaría a la vista sin aplicarse.
  function cambiar(filtro: Filtros) {
    pedir({ ...visto, q: campo.current?.value.trim(), ...filtro });
  }

  function vaciarCampo() {
    if (campo.current) {
      campo.current.value = "";
      campo.current.focus();
    }
    if (visto.q) cambiar({});
  }

  function limpiar(e: MouseEvent<HTMLButtonElement>) {
    if (campo.current) {
      campo.current.value = "";
      // El botón va a desaparecer: con teclado, el foco pasa al campo.
      if (e.currentTarget.matches(":focus-visible")) campo.current.focus();
    }
    pedir({});
  }

  return (
    <ListNavigation.Provider value={navegar}>
      {isPending && (
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary-soft/30">
          <div className="loading-bar h-full bg-primary" />
        </div>
      )}

      <a href="#noticias" className="skip-link">
        Saltar a las noticias
      </a>

      <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            // En el móvil, cierra el teclado para que se vean los resultados.
            if (window.matchMedia("(pointer: coarse)").matches) {
              campo.current?.blur();
            }
            cambiar({});
          }}
          className="flex gap-2 lg:flex-1"
        >
          <div className="relative min-w-0 flex-1">
            <input
              ref={campo}
              id="buscar"
              name="q"
              enterKeyHint="search"
              autoComplete="off"
              defaultValue={active.q ?? ""}
              placeholder="Buscar noticias y videos..."
              aria-label="Buscar noticias y videos"
              className="peer h-11 w-full scroll-mt-24 rounded-lg border border-field bg-bg pl-4 pr-11 text-base text-fg-strong placeholder:text-muted-fg placeholder-shown:pr-2 sm:text-sm lg:h-10"
            />
            <button
              type="button"
              onClick={vaciarCampo}
              aria-label="Vaciar el buscador"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-muted-fg hover:text-fg-strong peer-placeholder-shown:hidden"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
          <button type="submit" className="btn btn-primary min-w-[6.5rem] px-4 lg:min-h-10">
            {isPending && <Spinner />}
            Buscar
          </button>
        </form>

        {/* En el móvil, una sola fila que se desliza, difuminada por donde sigue. El
            margen de arriba y abajo deja sitio al anillo de foco, que si no se cortaría. */}
        <div
          ref={fila}
          className="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <div role="group" aria-label="Tipo" className="flex shrink-0 -space-x-px">
            {TIPOS.map(({ value, label }) => (
              <button
                key={label}
                aria-pressed={visto.tipo === value}
                onClick={() => cambiar({ tipo: value })}
                className={`${CONTROL} relative px-4 text-sm font-medium first:rounded-l-lg last:rounded-r-lg focus-visible:z-[2] lg:px-3.5 ${
                  visto.tipo === value ? ELEGIDO : LIBRE
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Select
            label="Categoría"
            todas="Categoría: todas"
            value={visto.categoria}
            onChange={(v) => cambiar({ categoria: v as Categoria })}
          >
            <Options opciones={opciones.categorias} />
          </Select>

          <Select
            label="Fuente"
            todas="Fuente: todas"
            value={visto.fuente}
            onChange={(fuente) => cambiar({ fuente })}
          >
            {opciones.medios.length > 0 && (
              <optgroup label="Medios">
                <Options opciones={opciones.medios} />
              </optgroup>
            )}
            {opciones.canales.length > 0 && (
              <optgroup label="Canales de YouTube">
                <Options opciones={opciones.canales} />
              </optgroup>
            )}
          </Select>
        </div>
      </div>

      <div className="mb-5 mt-3 flex items-baseline justify-between gap-4 text-sm text-muted-fg sm:mb-7">
        <p
          ref={linea}
          role="status"
          tabIndex={-1}
          className="min-w-0 [overflow-wrap:anywhere]"
        >
          {isPending ? (
            <>
              {pedido.q && pedido.q !== active.q
                ? `Buscando “${pedido.q}”…`
                : "Cargando…"}
              {tarda && " Puede tardar unos segundos."}
            </>
          ) : (
            estado
          )}
        </p>
        {Object.values(visto).some(Boolean) && (
          <button onClick={limpiar} className="link -my-3 shrink-0 py-3 text-fg-soft">
            Limpiar filtros
          </button>
        )}
      </div>

      <div
        id="noticias"
        tabIndex={-1}
        aria-busy={isPending}
        className={`scroll-mt-20 transition-opacity duration-200 focus:outline-none ${
          isPending ? "opacity-40" : ""
        }`}
      >
        {children}
      </div>
    </ListNavigation.Provider>
  );
}

function Select({
  label,
  todas,
  value = "",
  onChange,
  children,
}: {
  label: string;
  todas: string;
  value?: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  // En Windows, las flechas cambian de opción sin abrir la lista, y cada cambio
  // cargaría otra página. Así la abren, y se elige con Intro.
  function handleKeyDown(e: KeyboardEvent<HTMLSelectElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (e.altKey || !e.currentTarget.showPicker) return;
    e.currentTarget.showPicker();
    e.preventDefault();
  }

  // -webkit-touch-callout solo existe en iPhone y iPad: con letra de menos de
  // 16 px, el iPhone amplía la página al tocar el desplegable.
  return (
    <div className="relative w-44 shrink-0 sm:w-48">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        className={`${CONTROL} w-full appearance-none truncate rounded-lg pl-3 pr-9 text-sm max-sm:supports-[-webkit-touch-callout:none]:text-base ${
          value ? `${ELEGIDO} font-medium` : LIBRE
        }`}
      >
        <option value="" className="bg-bg text-fg">
          {todas}
        </option>
        {children}
      </select>
      <ChevronDownIcon
        className={`pointer-events-none absolute right-3 top-1/2 z-[2] h-4 w-4 -translate-y-1/2 ${
          value ? "text-primary-fg" : "text-fg-soft"
        }`}
      />
    </div>
  );
}

function Options({ opciones }: { opciones: Opcion[] }) {
  return opciones.map(({ valor, nombre, total }) => (
    <option key={valor} value={valor} className="bg-bg text-fg">
      {total === undefined ? nombre : `${nombre} (${total})`}
    </option>
  ));
}

function Spinner() {
  return (
    <span
      className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
      aria-hidden="true"
    />
  );
}
