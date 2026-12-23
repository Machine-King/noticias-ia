"use client";

import { useEffect, useState } from "react";

import { MoonIcon, SunIcon } from "@/components/icons";

const STORAGE_KEY = "theme";

type Theme = "light" | "dark";

/** El tema guardado o, si no hay, el del sistema. */
function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved === "dark" ? "dark" : "light";
  } catch {
    /* storage deshabilitado: manda el sistema */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function ThemeToggle() {
  // null durante el primer render para evitar mismatch SSR↔CSR.
  const [theme, setTheme] = useState<Theme | null>(null);

  // El script de layout.tsx ya lo ha aplicado, pero en las páginas de error
  // React vuelve a crear el <html> y se pierde.
  useEffect(() => {
    const current = readTheme();
    applyTheme(current);
    setTheme(current);
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage deshabilitado, ignoramos */
    }
  }

  const Icon = theme === "dark" ? SunIcon : MoonIcon;
  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Activar modo claro" : "Activar modo oscuro"}
      title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
      className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-soft hover:bg-muted hover:text-fg-strong sm:h-9 sm:w-9"
    >
      <Icon className="h-[1.125rem] w-[1.125rem] sm:h-4 sm:w-4" />
    </button>
  );
}
