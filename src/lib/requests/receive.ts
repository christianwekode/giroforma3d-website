import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { z } from "zod";
import { MAX_FILE_BYTES, rejectReason } from "../files";
import type { Attachment } from "../mail/send";

const unzip = promisify(gunzip);

/** Error que se puede enseñar a quien envía el formulario. */
export class RequestError extends Error {}

/** Lee y comprueba lo que manda `sendRequest`. Devuelve `null` si lo ha rellenado un robot. */
export async function receiveRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ data: T; file?: Attachment } | null> {
  const form = await request.formData().catch(() => {
    throw new RequestError("No hemos recibido bien los datos. Vuelve a intentarlo.");
  });
  if (form.get("web")) return null;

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
  return { data: parsed.data, file: { filename: safeName(upload.name), content } };
}

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return typeof value === "string" ? JSON.parse(value) : undefined;
  } catch {
    return undefined;
  }
}

/** Quita rutas y caracteres de control del nombre del archivo. */
function safeName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, "-").slice(-120);
}

/** Ejecuta el envío y convierte los errores en respuestas. */
export async function respond(action: () => Promise<void>): Promise<Response> {
  try {
    await action();
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ error: error.message }, { status: 400 });
    console.error("No se ha podido enviar la solicitud:", error);
    return Response.json(
      { error: "No hemos podido enviarlo. Vuelve a intentarlo en unos minutos o escríbenos por correo." },
      { status: 500 },
    );
  }
}
