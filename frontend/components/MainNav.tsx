"use client";

import { usePathname } from "next/navigation";

import { SearchIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="flex shrink-0 items-center gap-1 text-sm sm:gap-1.5"
    >
      {/* Lleva el foco al buscador. En la portada no cambia de dirección, para
          no perder los filtros. */}
      <a
        href={pathname === "/" ? "#buscar" : "/#buscar"}
        className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg text-fg-soft hover:bg-muted hover:text-fg-strong sm:h-9 sm:px-3"
      >
        <SearchIcon className="h-[1.125rem] w-[1.125rem] sm:h-4 sm:w-4" />
        <span className="max-sm:sr-only">Buscar</span>
      </a>
      <a
        href="/suscribirse"
        aria-current={pathname === "/suscribirse" ? "page" : undefined}
        className="flex h-11 items-center rounded-lg border border-field px-3 font-medium text-fg-strong hover:bg-muted aria-[current=page]:bg-muted sm:h-9"
      >
        Suscribirse
      </a>
      <ThemeToggle />
    </nav>
  );
}
