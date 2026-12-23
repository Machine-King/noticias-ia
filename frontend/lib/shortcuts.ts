/** Atajos de teclado de la lista. Se pueden apagar en /como-funciona: a quien
 *  dicta por voz, una letra suelta puede moverle la página sin querer. */

const KEY = "noticias-ia.sin-atajos";

export function shortcutsOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) === null;
  } catch {
    return true;
  }
}

export function setShortcutsOn(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, "1");
  } catch {
    // storage deshabilitado; ignoramos
  }
}
