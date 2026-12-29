import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { z } from "zod";
import { MAX_FILE_BYTES, rejectReason } from "../files";
import type { Attachment } from "../mail/send";

const unzip = promisify(gunzip);
const MAX_PREVIEW_BYTES = 200 * 1024;

/** Error que se puede enseñar a quien envía el formulario. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

interface ReceivedForm<T> {
  data: T;
  file?: Attachment;
  preview?: Attachment;
}

/** Lee y comprueba lo que manda `sendRequest`. Devuelve `null` si lo ha rellenado un robot. */
export async function receiveRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<ReceivedForm<T> | null> {
  const form = await request.formData().catch(() => {
    throw new RequestError("No hemos recibido bien los datos. Vuelve a intentarlo.");
  });
  return form.get("web") ? null : receiveForm(form, schema);
}

export async function receiveForm<T>(form: FormData, schema: z.ZodType<T>): Promise<ReceivedForm<T>> {
  const parsed = schema.safeParse(parseJson(form.get("datos")));
  if (!parsed.success) {
    console.warn("Solicitud rechazada:", z.prettifyError(parsed.error));
    throw new RequestError("Revisa los datos del formulario.");
  }

  const upload = form.get("archivo");
  if (!(upload instanceof File)) return { data: parsed.data };

  const received = Buffer.from(await upload.arrayBuffer());
  const content =
    form.get("comprimido") === "gzip"
      ? await unzip(received, { maxOutputLength: MAX_FILE_BYTES }).catch(() => {
          throw new RequestError("No hemos podido abrir el archivo. Vuelve a subirlo.");
        })
      : received;
  const reason = rejectReason(upload.name, content.byteLength);
  if (reason) throw new RequestError(reason);
  return {
    data: parsed.data,
    file: { filename: safeName(upload.name), content },
    preview: await readPreview(form.get("vista")),
  };
}

/** Imagen de la pieza que hace el visor. Si no es un JPEG pequeño, se sigue sin ella. */
async function readPreview(value: FormDataEntryValue | null): Promise<Attachment | undefined> {
  if (!(value instanceof File) || value.size > MAX_PREVIEW_BYTES) return undefined;
  const content = Buffer.from(await value.arrayBuffer());
  const isJpeg = content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  return isJpeg ? { filename: "pieza.jpg", content, contentType: "image/jpeg" } : undefined;
}

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return typeof value === "string" ? JSON.parse(value) : undefined;
  } catch {
    return undefined;
  }
}

/** Quita rutas y caracteres de control del nombre del archivo. */
export function safeName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, "-").slice(-120);
}

/** Lee y comprueba un cuerpo en JSON. */
export async function receiveJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await request.json().catch(() => undefined));
  if (parsed.success) return parsed.data;
  console.warn("Petición rechazada:", z.prettifyError(parsed.error));
  throw new RequestError("Revisa los datos.");
}

/** Ejecuta la acción, responde con lo que devuelva y convierte los errores en respuestas. */
export async function respond(action: () => Promise<object | void>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json((await action()) ?? { ok: true }, { headers });
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status, headers });
    console.error("No se ha podido atender la petición:", error);
    return Response.json(
      { error: "Algo ha fallado por nuestra parte. Vuelve a intentarlo en unos minutos o escríbenos por correo." },
      { status: 500, headers },
    );
  }
}
