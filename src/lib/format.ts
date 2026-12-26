const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const formatEuros = (value: number) => euros.format(value);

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
