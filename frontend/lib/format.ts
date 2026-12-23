const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

// El servidor va en UTC: sin zona, lo publicado de madrugada saldría como del
// día anterior.
const ZONA = "Europe/Madrid";

/** Días de calendario que han pasado: 0 es hoy y 1, ayer. */
function daysAgo(d: Date): number {
  // El formato sueco es el ISO: 2026-12-22.
  const day = (x: Date) =>
    Date.parse(x.toLocaleDateString("sv-SE", { timeZone: ZONA }));
  return Math.round((day(new Date()) - day(d)) / DAY);
}

/** Devuelve "hace 2 h" / "ayer" / "hace 3 días" si es reciente,
 *  o la fecha absoluta en formato corto si tiene más de una semana.
 *  Los espacios fijos evitan que «h» quede sola en otra línea. */
export function formatRelativeDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();

  if (diff >= 0) {
    if (diff < HOUR) return `hace\u00a0${Math.max(1, Math.floor(diff / 60000))}\u00a0min`;
    if (diff < DAY) return `hace\u00a0${Math.floor(diff / HOUR)}\u00a0h`;
    const days = daysAgo(d);
    if (days === 1) return "ayer";
    if (days < 7) return `hace\u00a0${days}\u00a0días`;
  }
  return d.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: ZONA,
  });
}

/** Rótulo de un día de la lista: «Hoy», «Ayer», «Domingo 20 de diciembre». */
export function formatDay(iso: string): string {
  const d = new Date(iso);
  const days = daysAgo(d);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  const text = formatWeekday(d);
  const year = days > 300 ? ` de ${d.getFullYear()}` : "";
  return text[0].toUpperCase() + text.slice(1) + year;
}

/** «lunes 28 de diciembre» */
export function formatWeekday(d: Date): string {
  return d
    .toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: ZONA,
    })
    .replace(",", "");
}

/** Fecha y hora completas, para poder citar: «22 de diciembre de 2026 a las 14:32». */
export function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleString("es-ES", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: ZONA,
  });
}

/** Próximo envío de la newsletter: lunes a las 09:00 UTC, como en vercel.json. */
export function nextDigest(): Date {
  const d = new Date();
  d.setUTCHours(9, 0, 0, 0);
  while (d.getUTCDay() !== 1 || d.getTime() <= Date.now()) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}
