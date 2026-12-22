"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from "react";

import { CATEGORIA_LABEL, type Categoria } from "@/lib/supabase";

type Filtros = {
  tipo?: string;
  fuente?: string;
  categoria?: string;
  q?: string;
};

type Props = {
  fuentes: string[];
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
];

const CATEGORIAS: Categoria[] = [
  "producto",
  "investigacion",
  "regulacion",
  "negocios",
  "tutorial",
  "opinion",
];

const SELECT =
  "h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-sm text-fg-soft focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:flex-none lg:h-10";

export function Filters({ fuentes, active, estado, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [pedido, setPedido] = useState(active);
  const [tarda, setTarda] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const enviada = useRef(active.q ?? "");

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

  // Si nada coincide, la búsqueda por tema puede tardar varios segundos.
  useEffect(() => {
    if (!isPending) return;
    const id = setTimeout(() => setTarda(true), 1000);
    return () => {
      clearTimeout(id);
      setTarda(false);
    };
  }, [isPending]);

  function pedir(filtros: Filtros) {
    const params = new URLSearchParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) params.set(clave, valor);
    }
    const qs = params.toString();
    enviada.current = filtros.q ?? "";
    setPedido(filtros);
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  // Lo escrito en el campo cuenta con cualquier filtro, aunque no se haya
  // pulsado «Buscar»: si no, quedaría a la vista sin aplicarse.
  function cambiar(filtro: Filtros) {
    pedir({ ...visto, q: campo.current?.value.trim(), ...filtro });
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
    <>
      {isPending && (
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary-soft/30">
          <div className="loading-bar h-full bg-primary" />
        </div>
      )}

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
          <input
            ref={campo}
            name="q"
            defaultValue={active.q ?? ""}
            placeholder="Buscar noticias y videos..."
            aria-label="Buscar noticias y videos"
            className="h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-4 text-base text-fg-strong placeholder:text-muted-fg focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:text-sm lg:h-10"
          />
          <button
            type="submit"
            className="inline-flex h-11 min-w-[6.5rem] items-center justify-center gap-2 rounded-lg bg-fg-strong px-4 text-sm font-medium text-bg transition hover:bg-fg-strong/90 lg:h-10"
          >
            {isPending && <Spinner />}
            Buscar
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <div
            role="group"
            aria-label="Tipo"
            className="flex w-full gap-2 sm:w-auto"
          >
            {TIPOS.map(({ value, label }) => (
              <button
                key={label}
                aria-pressed={visto.tipo === value}
                onClick={() => cambiar({ tipo: value })}
                className={`h-11 flex-1 rounded-lg border px-3 text-sm font-medium transition sm:flex-none lg:h-10 ${
                  visto.tipo === value
                    ? "border-fg-strong bg-fg-strong text-bg"
                    : "border-border bg-bg text-fg-soft hover:border-muted-fg/30 hover:bg-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Categoría"
            value={visto.categoria ?? ""}
            onChange={(e) => cambiar({ categoria: e.target.value })}
            className={SELECT}
          >
            <option value="">Todas las categorías</option>
            {CATEGORIAS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIA_LABEL[c]}
              </option>
            ))}
          </select>

          <select
            aria-label="Fuente"
            value={visto.fuente ?? ""}
            onChange={(e) => cambiar({ fuente: e.target.value })}
            className={SELECT}
          >
            <option value="">Todas las fuentes</option>
            {fuentes.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-2 mt-4 flex items-baseline justify-between gap-4 text-sm text-muted-fg">
        <p role="status" className="min-w-0 [overflow-wrap:anywhere]">
          {isPending ? (
            <>
              {pedido.q ? `Buscando “${pedido.q}”…` : "Cargando…"}
              {tarda && " Puede tardar unos segundos."}
            </>
          ) : (
            estado
          )}
        </p>
        {Object.values(visto).some(Boolean) && (
          <button
            onClick={limpiar}
            className="-my-3 shrink-0 py-3 text-fg-soft underline underline-offset-2 hover:text-fg-strong"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <div
        aria-busy={isPending}
        className={`transition-opacity duration-200 ${
          isPending ? "opacity-40" : ""
        }`}
      >
        {children}
      </div>
    </>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
  );
}
