"use client";

import { useEffect } from "react";

import { shortcutsOn } from "@/lib/shortcuts";

/** «/» lleva al buscador; «j» y «k», a la noticia siguiente y a la anterior. */
export function Shortcuts() {
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        target.closest("input, select, textarea") ||
        !shortcutsOn()
      ) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("buscar")?.focus();
      } else if (e.key === "j" || e.key === "k") {
        move(e.key === "j" ? 1 : -1);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  return null;
}

function move(step: 1 | -1) {
  const stories = [
    ...document.querySelectorAll<HTMLElement>("#noticias [data-story]"),
  ];
  const current = stories.indexOf(document.activeElement as HTMLElement);
  // Sin ninguna enfocada, se empieza por la primera que se ve en pantalla.
  const next =
    current === -1
      ? stories.findIndex((s) => s.getBoundingClientRect().top > 60)
      : current + step;
  stories[next]?.focus();
}
