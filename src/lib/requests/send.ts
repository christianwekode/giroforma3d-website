import { MAX_UPLOAD_BYTES } from "../files";

/** Envía un formulario al servidor con su archivo. Devuelve el mensaje de error, o `undefined` si ha ido bien. */
export async function sendRequest(url: string, data: unknown, honeypot: string, file?: File): Promise<string | undefined> {
  try {
    const body = new FormData();
    body.set("datos", JSON.stringify(data));
    body.set("web", honeypot);
    if (file) {
      const compressed = await gzip(file);
      const smaller = compressed && compressed.size < file.size;
      const content = smaller ? compressed : file;
      if (content.size > MAX_UPLOAD_BYTES)
        return "El archivo pesa demasiado para enviarlo desde aquí. Prueba a simplificar la malla o escríbenos.";
      body.set("archivo", content, file.name);
      if (smaller) body.set("comprimido", "gzip");
    }
    const response = await fetch(url, { method: "POST", body });
    if (response.ok) return undefined;
    const answer: { error?: string } | null = await response.json().catch(() => null);
    return answer?.error ?? "No hemos podido enviarlo. Vuelve a intentarlo en unos minutos.";
  } catch {
    return "No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.";
  }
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
