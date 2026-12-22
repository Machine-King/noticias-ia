const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

/** Devuelve "hace 2 horas" / "ayer" / "hace 3 días" si es reciente,
 *  o la fecha absoluta en formato corto si tiene más de una semana. */
export function formatRelativeDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();

  if (diff < 0) return formatAbsolute(d);
  if (diff < HOUR) {
    const m = Math.max(1, Math.floor(diff / 60000));
    return `hace ${m} min`;
  }
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    return `hace ${h} h`;
  }
  if (diff < 2 * DAY) return "ayer";
  if (diff < 7 * DAY) {
    const days = Math.floor(diff / DAY);
    return `hace ${days} días`;
  }
  return formatAbsolute(d);
}

function formatAbsolute(d: Date): string {
  return d.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function isFresh(iso: string | null, hours = 24): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < hours * HOUR;
}
