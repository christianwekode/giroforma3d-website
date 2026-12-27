import { getDb } from "../db/connect";
import { formatCents } from "../format";
import { describeOptions, describeQuantity } from "../options";
import { readPreview } from "../orders/files";
import { totalCents, type OrderMail } from "../orders/mails";
import { orderNumber } from "../orders/rules";
import type { Order } from "../orders/store";
import { SITE } from "../site";
import { escape } from "./html";
import { sendMail, type Attachment, type Mail } from "./send";

interface Extras {
  /** Dirección de la web, para los enlaces. */
  origin: string;
  file: string;
  preview?: Attachment;
  /** Archivo 3D que se adjunta al aviso de una solicitud nueva. */
  model?: Attachment;
}

const PREVIEW_ID = "vista-previa";
const MUTED = "#5b5b5b";

/** Envía los correos de un cambio. Si alguno falla se anota y se sigue con el resto. Devuelve si han salido todos. */
export async function deliverMails(
  { order, mails }: { order: Order; mails: OrderMail[] },
  origin: string,
  model?: Attachment,
): Promise<boolean> {
  if (!mails.length) return true;
  const db = await getDb();
  const [{ name: file }] = await db.query<{ name: string }>(
    "select name from order_files where order_id = $1 and kind = 'model'",
    [order.id],
  );
  const stored = await readPreview(db, order.id);
  const preview = stored && { filename: "pieza.jpg", content: stored.content, contentType: stored.type, cid: PREVIEW_ID };
  const results = await Promise.allSettled(
    mails.map((mail) => sendMail(renderOrderMail(order, mail, { origin, file, preview, model }))),
  );
  for (const result of results)
    if (result.status === "rejected") console.error(`No se ha enviado un correo del pedido ${orderNumber(order.id)}:`, result.reason);
  return results.every((result) => result.status === "fulfilled");
}

export function renderOrderMail(order: Order, mail: OrderMail, { origin, file, preview, model }: Extras): Mail {
  const client = mail.to === "client";
  const number = orderNumber(order.id);
  const page = `${origin}${client ? "" : "/admin"}/pedidos/${order.token}`;
  const link = mail.link ?? page;
  const summary = [`${file}, ${describeQuantity(order.options.quantity, order.model.pieces)}`, describeOptions(order.options)];
  const prices = mail.price
    ? [["Pieza", order.pieceCents!], ["Envío", order.shippingCents!], ["Total, IVA incluido", totalCents(order)]] as const
    : [];
  const footer = client
    ? `${SITE.name}, ${SITE.email}. Te escribimos porque has pedido un presupuesto en nuestra web.`
    : `Aviso automático de la web de ${SITE.name}.`;

  const row = (content: string, gap = 24) => `<tr><td style="padding:0 0 ${gap}px">${content}</td></tr>`;
  const html = `<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background:#f2f2f2;font:15px/1.5 Inter,Helvetica,Arial,sans-serif;color:#000"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto"><tr><td style="padding:40px 24px"><p style="margin:0 0 24px;font-size:24px;line-height:1.2;font-weight:500">${escape(SITE.name)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:24px"><tr><td style="padding:32px 32px ${mail.note ? 32 : 8}px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${[
    row(`<h1 style="margin:0;font-size:27px;line-height:1.3;font-weight:400">${escape(mail.title)}</h1>`, 8),
    row(`<p style="margin:0;color:${MUTED}">${escape(mail.text)}</p>`),
    mail.quote &&
      row(
        `<div style="padding:16px 20px;border-radius:16px;background:#f8f8f8"><p style="margin:0 0 4px;font-size:14px;font-weight:600">${escape(mail.quote.author)}</p><p style="margin:0;word-break:break-word">${escape(mail.quote.text)}</p></div>`,
      ),
    row(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d1d1d1;border-radius:16px"><tr>${
        preview
          ? `<td width="72" style="padding:16px 0 16px 16px;vertical-align:top"><img src="cid:${PREVIEW_ID}" width="72" height="72" alt="" style="display:block;border-radius:12px"></td>`
          : ""
      }<td style="padding:16px;font-size:14px;color:${MUTED};word-break:break-word"><p style="margin:0 0 4px;font-size:15px;font-weight:500;color:#000">Pedido ${number}</p>${summary.map((text) => `<p style="margin:0">${escape(text)}</p>`).join("")}</td></tr></table>`,
    ),
    prices.length &&
      row(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${prices
          .map(([label, cents], i) => {
            const total = i === prices.length - 1;
            const style = total ? "padding:12px 0 0;border-top:1px solid #d1d1d1" : `padding:0 0 ${i ? 12 : 8}px`;
            return `<tr><td style="${style};color:${MUTED}">${label}</td><td align="right" style="${style};white-space:nowrap${total ? ";font-size:27px;line-height:1.3" : ""}">${escape(formatCents(cents))}</td></tr>`;
          })
          .join("")}</table>`,
      ),
    row(
      `<a href="${escape(link)}" style="display:block;padding:18px 24px;border-radius:33px;background:#0e0e0e;color:#fff;font-size:14px;line-height:1.2;font-weight:500;text-align:center;text-decoration:none">${escape(mail.button)}</a>`,
    ),
    mail.note && row(`<p style="margin:0;font-size:14px;line-height:1.4;text-align:center;color:${MUTED}">${escape(mail.note)}</p>`, 0),
  ]
    .filter(Boolean)
    .join("")}</table></td></tr></table><p style="margin:24px 0 0;font-size:13px;line-height:1.4;color:${MUTED}">${escape(footer)}</p></td></tr></table></body></html>`;

  const text = [
    mail.title,
    mail.text,
    mail.quote && `${mail.quote.author}:\n${mail.quote.text}`,
    [`Pedido ${number}`, ...summary].join("\n"),
    prices.length && prices.map(([label, cents]) => `${label}: ${formatCents(cents)}`).join("\n"),
    `${mail.button}: ${link}`,
    mail.note,
    footer,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    to: client ? { name: order.name, address: order.email } : undefined,
    replyTo: client ? { name: SITE.name, address: SITE.email } : { name: order.name, address: order.email },
    subject: `${mail.subject}, pedido ${number}`,
    attachments: [preview, client ? undefined : model].filter((attachment) => attachment !== undefined),
    html,
    text,
  };
}
