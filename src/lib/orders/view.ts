import type { Queries } from "../db/connect";
import { listFiles, toFileView } from "./files";
import { canCancel, canClaim, canWrite, claimDeadline, orderNumber } from "./rules";
import { listEvents, type Order, type OrderSummary } from "./store";
import type { OrderRow, OrderView, Role } from "./types";

/** Prepara el pedido para el navegador, sin los datos internos. */
export async function viewOrder(db: Queries, order: Order, role: Role): Promise<OrderView> {
  const [events, files] = await Promise.all([listEvents(db, order.id), listFiles(db, order.id)]);
  const { status, finishedAt, pieceCents, shippingCents, priceEvent } = order;
  const {
    token, name, email, phone, options, model, estimate, approxCents, paidCents, refundedCents, delivery, billing,
    trackingUrl, repeating, resolution, unread,
  } = order;
  return {
    role, token, status, name, email, phone, options, model, estimate, approxCents, paidCents, refundedCents,
    delivery, billing, trackingUrl, repeating, resolution, unread,
    number: orderNumber(order.id),
    createdAt: order.createdAt.toISOString(),
    file: toFileView(files.find((file) => file.kind === "model")!),
    price:
      priceEvent === null
        ? null
        : { event: priceEvent, pieceCents: pieceCents!, shippingCents: shippingCents!, totalCents: pieceCents! + shippingCents! },
    claimUntil: finishedAt && claimDeadline(finishedAt),
    checkoutOpen: status === "payment" && order.checkoutSession !== null,
    can: {
      write: canWrite(status),
      cancel: canCancel(role, status),
      claim: canClaim(order),
    },
    events: events.map(({ id, type, author, text, data, createdAt }) => ({
      id, type, author, text, data,
      at: createdAt.toISOString(),
      files: files.filter((file) => file.eventId === id).map(toFileView),
    })),
  };
}

export function toRow(order: OrderSummary): OrderRow {
  const { token, status, name, email, file, options, model, pieceCents, shippingCents, approxCents, unread } = order;
  return {
    token, status, name, email, file, options, unread,
    number: orderNumber(order.id),
    pieces: model.pieces,
    cents: pieceCents === null ? approxCents : pieceCents + shippingCents!,
    updatedAt: order.updatedAt.toISOString(),
  };
}
