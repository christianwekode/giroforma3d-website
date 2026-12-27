import type { Queries } from "../db/connect";
import { MAX_FILE_BYTES, MAX_FILE_MB } from "../files";
import { RequestError, safeName } from "../requests/receive";
import { MAX_FILES } from "./schema";
import { randomId } from "./store";
import type { FileView, Role } from "./types";

/** Los archivos se guardan en la base de datos, en trozos que caben en una petición de Vercel. */
export const PART_BYTES = 4 * 1024 * 1024;
/** Archivos subidos sin llegar a enviar el mensaje. */
const MAX_PENDING = 3 * MAX_FILES;

/** Imágenes que se enseñan en la página. Las demás se descargan. */
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];

interface StoredFile {
  id: string;
  orderId: number;
  eventId: number | null;
  kind: "model" | "preview" | "attachment";
  name: string;
  type: string;
  size: number;
}

export const isImage = (type: string) => IMAGE_TYPES.includes(type);

export const toFileView = ({ id, name, type, size }: StoredFile): FileView => ({ id, name, size, image: isImage(type) });

/** Guarda de una vez un archivo que ya está entero en el servidor. */
export async function saveFile(
  tx: Queries,
  orderId: number,
  kind: "model" | "preview",
  file: { filename: string; content: Buffer; type?: string },
): Promise<void> {
  const id = randomId();
  await tx.query(
    "insert into order_files (id, order_id, kind, author, name, type, size) values ($1, $2, $3, 'client', $4, $5, $6)",
    [id, orderId, kind, file.filename, file.type ?? "", file.content.byteLength],
  );
  await savePart(tx, id, 0, file.content);
}

const savePart = (tx: Queries, id: string, part: number, content: Uint8Array) =>
  tx.query(
    "insert into order_file_parts (file_id, part, content) values ($1, $2, $3) on conflict (file_id, part) do update set content = excluded.content",
    [id, part, content],
  );

/** Reserva un archivo adjunto. Su contenido llega después, con `receivePart`. */
export async function startAttachment(
  db: Queries,
  orderId: number,
  author: Role,
  file: { name: string; type: string; size: number },
): Promise<{ id: string; partBytes: number }> {
  if (file.size > MAX_FILE_BYTES) throw new RequestError(`El máximo por archivo es ${MAX_FILE_MB} MB.`);
  await db.query(
    "delete from order_files where kind = 'attachment' and event_id is null and created_at < now() - interval '1 day'",
  );
  const [{ pending }] = await db.query<{ pending: number }>(
    "select count(*)::int as pending from order_files where order_id = $1 and kind = 'attachment' and event_id is null",
    [orderId],
  );
  if (pending >= MAX_PENDING) throw new RequestError("Has subido demasiados archivos. Vuelve a intentarlo mañana.", 429);
  const id = randomId();
  await db.query(
    "insert into order_files (id, order_id, kind, author, name, type, size) values ($1, $2, 'attachment', $3, $4, $5, $6)",
    [id, orderId, author, safeName(file.name), file.type.toLowerCase(), file.size],
  );
  return { id, partBytes: PART_BYTES };
}

export async function receivePart(
  db: Queries,
  { orderId, author, id, part }: { orderId: number; author: Role; id: string; part: number },
  content: Uint8Array,
): Promise<void> {
  const [file] = await db.query<{ size: number }>(
    "select size from order_files where id = $1 and order_id = $2 and author = $3 and kind = 'attachment' and event_id is null",
    [id, orderId, author],
  );
  const expected = file && Math.min(PART_BYTES, file.size - part * PART_BYTES);
  if (!file || !Number.isInteger(part) || part < 0 || content.byteLength !== expected)
    throw new RequestError("El archivo no ha llegado bien. Vuelve a adjuntarlo.");
  await savePart(db, id, part, content);
}

/** Une a una entrada del historial los archivos que ya están subidos enteros. */
export async function attachFiles(tx: Queries, orderId: number, author: Role, ids: string[], eventId: number) {
  if (!ids.length) return;
  const attached = await tx.query(
    `update order_files f set event_id = $1
     where f.id = any($2::text[]) and f.order_id = $3 and f.author = $4 and f.kind = 'attachment' and f.event_id is null
       and f.size = (select coalesce(sum(length(content)), 0) from order_file_parts p where p.file_id = f.id)
     returning f.id`,
    [eventId, ids, orderId, author],
  );
  if (attached.length !== new Set(ids).size)
    throw new RequestError("Algún archivo no ha llegado bien. Vuelve a adjuntarlo.");
}

export const listFiles = (db: Queries, orderId: number) =>
  db.query<StoredFile>(
    `select id, order_id, event_id, kind, name, type, size from order_files
     where order_id = $1 and (kind = 'model' or event_id is not null) order by created_at, id`,
    [orderId],
  );

export async function readPreview(db: Queries, orderId: number): Promise<{ type: string; content: Buffer } | undefined> {
  const [preview] = await db.query<{ type: string; content: Uint8Array }>(
    `select f.type, p.content from order_files f join order_file_parts p on p.file_id = f.id
     where f.order_id = $1 and f.kind = 'preview'`,
    [orderId],
  );
  return preview && { type: preview.type, content: Buffer.from(preview.content) };
}

/** Abre un archivo para descargarlo. Quien tiene su identificador puede verlo: es tan largo como el del pedido. */
export async function openFile(db: Queries, id: string) {
  const [file] = await db.query<StoredFile>(
    "select id, order_id, event_id, kind, name, type, size from order_files where id = $1",
    [id],
  );
  if (!file) return undefined;
  const parts = await db.query<{ part: number }>("select part from order_file_parts where file_id = $1 order by part", [id]);
  const content = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = parts.shift();
      if (!next) return controller.close();
      const [{ content }] = await db.query<{ content: Uint8Array }>(
        "select content from order_file_parts where file_id = $1 and part = $2",
        [id, next.part],
      );
      controller.enqueue(new Uint8Array(content));
    },
  });
  return { ...file, content };
}
