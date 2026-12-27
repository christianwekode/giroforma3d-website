import type { Db } from "../db/connect";
import type { Attachment } from "../mail/send";
import type { QuoteRequest } from "../requests/schema";
import type { Outcome } from "./actions";
import { saveFile } from "./files";
import { adminMails, clientMails } from "./mails";
import { insertEvent, insertOrder } from "./store";

interface NewRequest {
  data: QuoteRequest;
  file: Attachment;
  /** Imagen de la pieza, para los correos. */
  preview?: Attachment;
  approxCents: number | null;
}

export async function createOrder(db: Db, { data, file, preview, approxCents }: NewRequest): Promise<Outcome> {
  const { comments, ...rest } = data;
  const order = await db.transaction(async (tx) => {
    const created = await insertOrder(tx, { ...rest, approxCents });
    await saveFile(tx, created.id, "model", file);
    if (preview) await saveFile(tx, created.id, "preview", { ...preview, type: preview.contentType });
    await insertEvent(tx, created.id, { type: "request", author: "client", data: { cents: approxCents ?? undefined } });
    if (comments) await insertEvent(tx, created.id, { type: "message", author: "client", text: comments });
    return created;
  });
  return { order, mails: [clientMails.request(order), adminMails.request(order, comments)] };
}
