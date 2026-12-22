"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";

import { CATEGORIA_LABEL, type Categoria } from "@/lib/supabase";

type Props = {
  fuentes: string[];
  active: {
    tipo?: string;
    fuente?: string;
    categoria?: string;
    q?: string;
  };
};

const CATEGORIAS: Categoria[] = [
  "producto",
  "investigacion",
  "regulacion",
  "negocios",
  "tutorial",
  "opinion",
];

export function Filters({ fuentes, active }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const setParam = useCallback(
    (key: string, value: string | undefined) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (value && value.length > 0) params.set(key, value);
      else params.delete(key);
      params.delete("page");
      const qs = params.toString();
      startTransition(() => {
        router.push(qs ? `${pathname}?${qs}` : pathname);
      });
    },
    [pathname, router, searchParams]
  );

  return (
    <div
      className={`mb-8 flex flex-col gap-3 transition-opacity ${
        isPending ? "opacity-60" : ""
      }`}
    >
      {isPending && (
        <div className="fixed left-0 right-0 top-0 z-50 h-0.5 overflow-hidden bg-primary-soft/30">
          <div className="loading-bar h-full bg-primary" />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setParam("q", String(fd.get("q") || ""));
        }}
        className="flex w-full gap-2"
      >
        <input
          name="q"
          defaultValue={active.q ?? ""}
          placeholder="Buscar noticias y videos..."
          disabled={isPending}
          className="w-full rounded-lg border border-border bg-bg px-4 py-2.5 text-sm text-fg-strong placeholder:text-muted-fg focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-wait"
        />
        <button
          type="submit"
          className="inline-flex min-w-[88px] items-center justify-center gap-2 rounded-lg bg-fg-strong px-4 py-2.5 text-sm font-medium text-bg transition hover:bg-fg-strong/90 disabled:opacity-60"
          disabled={isPending}
        >
          {isPending && <Spinner />}
          {isPending ? "..." : "Buscar"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <Pill
          label="Todo"
          active={!active.tipo}
          disabled={isPending}
          onClick={() => setParam("tipo", undefined)}
        />
        <Pill
          label="Noticias"
          active={active.tipo === "noticia"}
          disabled={isPending}
          onClick={() => setParam("tipo", "noticia")}
        />
        <Pill
          label="Videos"
          active={active.tipo === "video"}
          disabled={isPending}
          onClick={() => setParam("tipo", "video")}
        />

        <span className="mx-2 hidden h-5 w-px bg-border sm:block" />

        <select
          value={active.categoria ?? ""}
          disabled={isPending}
          onChange={(e) => setParam("categoria", e.target.value || undefined)}
          className="rounded-md border border-border bg-bg px-3 py-1.5 text-sm text-fg-soft focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-wait"
        >
          <option value="">Todas las categorías</option>
          {CATEGORIAS.map((c) => (
            <option key={c} value={c}>
              {CATEGORIA_LABEL[c]}
            </option>
          ))}
        </select>

        <select
          value={active.fuente ?? ""}
          disabled={isPending}
          onChange={(e) => setParam("fuente", e.target.value || undefined)}
          className="rounded-md border border-border bg-bg px-3 py-1.5 text-sm text-fg-soft focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-wait"
        >
          <option value="">Todas las fuentes</option>
          {fuentes.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        {(active.tipo || active.fuente || active.categoria || active.q) && (
          <button
            disabled={isPending}
            onClick={() => {
              startTransition(() => router.push(pathname));
            }}
            className="ml-auto text-sm text-muted-fg underline-offset-2 hover:text-fg-strong hover:underline disabled:cursor-wait"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}

function Pill({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-wait ${
        active
          ? "bg-fg-strong text-bg"
          : "border border-border bg-bg text-fg-soft hover:border-muted-fg/30 hover:bg-muted"
      }`}
    >
      {label}
    </button>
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
