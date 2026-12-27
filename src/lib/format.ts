const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const formatEuros = (value: number) => euros.format(value);
export const formatCents = (cents: number) => euros.format(cents / 100);

/** Lee un importe escrito a mano: "15,20", "15.2", "1.250,00 €". Devuelve céntimos, o `undefined` si no lo es. */
export function parseCents(text: string): number | undefined {
  let value = text.replace(/[\s€]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)) value = value.replaceAll(".", "");
  value = value.replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : undefined;
}

export function formatGrams(grams: number): string {
  return `${(grams < 10 ? Math.round(grams * 10) / 10 : Math.round(grams)).toLocaleString("es-ES")} g`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

export function formatSize(size: [number, number, number]): string {
  return `${size.map((mm) => (mm < 10 ? Math.round(mm * 10) / 10 : Math.round(mm)).toLocaleString("es-ES")).join(" × ")} mm`;
}

export function formatVolume(cubicMillimeters: number): string {
  if (cubicMillimeters < 100) return `${cubicMillimeters.toLocaleString("es-ES", { maximumFractionDigits: 1 })} mm³`;
  const value = cubicMillimeters / 1000;
  return `${value.toLocaleString("es-ES", { maximumFractionDigits: value < 10 ? 1 : 0 })} cm³`;
}

export const formatDays = (days: number) => `${days} ${days === 1 ? "día laborable" : "días laborables"}`;

const TIME_ZONE = "Europe/Madrid";
const dateFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("es-ES", { timeZone: TIME_ZONE, ...options });
  return (date: Date | string) => format.format(new Date(date));
};

/** "27 de diciembre de 2026" */
export const formatDate = dateFormat({ dateStyle: "long" });
/** "14 de enero" */
export const formatDayMonth = dateFormat({ day: "numeric", month: "long" });
/** "27 dic, 10:24" */
export const formatMoment = dateFormat({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const formatShortDay = dateFormat({ day: "numeric", month: "short" });
const formatShortDate = dateFormat({ day: "numeric", month: "short", year: "numeric" });

// En Suecia las fechas ya se escriben como `2026-12-27`.
const isoDay = new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** Día en España, como `2026-12-27`. */
export const dayOf = (date: Date | string) => isoDay.format(new Date(date));

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "Hace 20 min", "Hace 3 h", "Ayer" o "24 dic" */
export function formatAgo(date: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return "Ahora";
  if (minutes < 60) return `Hace ${minutes} min`;
  const [day, today] = [dayOf(date), dayOf(now)];
  if (day === today) return `Hace ${Math.floor(minutes / 60)} h`;
  if (day === addDays(today, -1)) return "Ayer";
  return day.slice(0, 4) === today.slice(0, 4) ? formatShortDay(date) : formatShortDate(date);
}
