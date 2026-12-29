import { MAX_UPLOAD_BYTES } from "../files";

export interface Submission {
  data: unknown;
  file?: File;
  /** Foto de la pieza. */
  preview?: Blob;
}

type Result<Answer> = { answer: Answer; problem?: undefined } | { answer?: undefined; problem: string };

export const TOO_HEAVY =
  "El archivo pesa demasiado para enviarlo desde aquí. Prueba a simplificar la malla o escríbenos.";
export const NO_CONNECTION = "No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.";

/** Envía un formulario al servidor con su archivo. Devuelve la respuesta o el mensaje de error. */
export async function sendRequest<Answer>(
  url: string,
  { data, file, preview }: Submission,
  honeypot: string,
): Promise<Result<Answer>> {
  try {
    const body = new FormData();
    body.set("datos", JSON.stringify(data));
    body.set("web", honeypot);
    if (file) {
      const size = await attach(body, file);
      if (size > MAX_UPLOAD_BYTES) return { problem: TOO_HEAVY };
      if (preview && size + preview.size <= MAX_UPLOAD_BYTES) body.set("vista", preview, "vista.jpg");
    }
    const response = await fetch(url, { method: "POST", body });
    const answer = await response.json().catch(() => null);
    if (response.ok) return { answer };
    return { problem: answer?.error ?? "No hemos podido enviarlo. Vuelve a intentarlo en unos minutos." };
  } catch {
    return { problem: NO_CONNECTION };
  }
}

/** Añade el archivo al formulario, comprimido si así ocupa menos. Devuelve cuántos bytes se van a enviar. */
export async function attach(body: FormData, file: File): Promise<number> {
  const compressed = await gzip(file);
  const smaller = compressed && compressed.size < file.size;
  const content = smaller ? compressed : file;
  body.set("archivo", content, file.name);
  if (smaller) body.set("comprimido", "gzip");
  return content.size;
}

async function gzip(file: File): Promise<Blob | undefined> {
  if (typeof CompressionStream === "undefined") return undefined;
  return new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

/** Errores de los campos comunes, para enseñarlos junto a cada uno. */
export function checkPerson(name: string, email: string): { name?: string; email?: string } {
  return {
    ...(name.trim() ? {} : { name: "Escribe tu nombre." }),
    ...(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? {} : { email: "Escribe un correo válido." }),
  };
}
