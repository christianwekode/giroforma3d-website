/** Límite de tamaño de los archivos. También se comprueba en el servidor. */
export const MAX_FILE_MB = 5;

/**
 * Vercel no acepta peticiones de más de 4,5 MB, así que el archivo viaja comprimido.
 * Los 3MF ya vienen comprimidos y no se reducen más: su límite es este.
 */
export const MAX_UPLOAD_MB = 4.4;

const MB = 1024 * 1024;
export const MAX_FILE_BYTES = MAX_FILE_MB * MB;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * MB;

export type ModelFormat = "stl" | "obj" | "3mf" | "step";

const EXTENSIONS: Record<string, ModelFormat> = { stl: "stl", obj: "obj", "3mf": "3mf", step: "step", stp: "step" };

export const ACCEPT = Object.keys(EXTENSIONS)
  .map((extension) => `.${extension}`)
  .join(",");

export const FORMATS_TEXT = `STL, OBJ, 3MF o STEP, hasta ${MAX_FILE_MB} MB`;

export function formatOf(fileName: string): ModelFormat | undefined {
  return EXTENSIONS[fileName.split(".").pop()?.toLowerCase() ?? ""];
}

/** Devuelve el motivo por el que no se puede aceptar el archivo, o `undefined` si vale. */
export function rejectReason(name: string, size: number): string | undefined {
  const format = formatOf(name);
  if (!format) return "Solo aceptamos archivos STL, OBJ, 3MF o STEP.";
  if (size === 0) return "El archivo está vacío.";
  if (size > MAX_FILE_BYTES) return `Pesa ${formatMegabytes(size)} y el máximo son ${MAX_FILE_MB} MB.`;
  if (format === "3mf" && size > MAX_UPLOAD_BYTES)
    return `Pesa ${formatMegabytes(size)} y los 3MF pueden pesar hasta ${formatNumber(MAX_UPLOAD_MB, 1)} MB.`;
}

const formatNumber = (value: number, decimals: number) =>
  value.toLocaleString("es-ES", { maximumFractionDigits: decimals });

const formatMegabytes = (bytes: number) => `${formatNumber(bytes / MB, 1)} MB`;

export function formatBytes(bytes: number): string {
  return bytes < MB / 10 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : formatMegabytes(bytes);
}
