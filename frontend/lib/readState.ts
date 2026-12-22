/** Estado "ya leído" persistido en localStorage. Es client-only.
 *  Guardamos un Set serializado como array. Limitamos a 1000 IDs para
 *  no inflar el storage. */

const KEY = "noticias-ia.read-ids";
const MAX = 1000;

function load(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "number") : [];
  } catch {
    return [];
  }
}

function save(ids: number[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = ids.slice(-MAX);
    window.localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // storage lleno o deshabilitado; ignoramos
  }
}

export function isRead(id: number): boolean {
  return load().includes(id);
}

export function markRead(id: number): void {
  const ids = load();
  if (ids.includes(id)) return;
  ids.push(id);
  save(ids);
}

export function clearRead(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
