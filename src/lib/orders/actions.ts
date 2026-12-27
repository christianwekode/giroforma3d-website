import type { Db, Queries } from "../db/connect";
import { RequestError } from "../requests/receive";
import { attachFiles } from "./files";
import { adminMails, clientMails, totalCents, type OrderMail } from "./mails";
import type { Payments, Session } from "./payments";
import { canCancel, canClaim, canWrite, claimDeadline } from "./rules";
import type { Action, Checkout } from "./schema";
import { insertEvent, lockOrder, updateOrder, type Order } from "./store";
import type { EventData, EventType, Role, Status } from "./types";

/**
 * Todo lo que cambia un pedido. Cada acción bloquea el pedido, comprueba que sigue en el estado que
 * toca y guarda el cambio con su entrada en el historial. Los correos se devuelven para enviarlos después.
 */
export interface Outcome {
  order: Order;
  mails: OrderMail[];
  /** Por qué no se ha hecho lo que se pedía. */
  notice?: string;
}

const PAID_MEANWHILE = "El pago ha llegado justo ahora, así que no hemos hecho el cambio.";
const OUTDATED = "El pedido ha cambiado mientras tanto. Revisa cómo está ahora y vuelve a intentarlo.";
const ADMIN_ONLY: Action["action"][] = [
  "price", "void-price", "produce", "ship", "change-tracking", "finish", "resolve", "seen",
];

/** El cliente ha pagado justo cuando se intentaba cerrar la página de pago. */
class PaidMeanwhile extends Error {
  constructor(readonly session: Session) {
    super();
  }
}

/** Pedido bloqueado durante una transacción. */
class Work {
  mails: OrderMail[] = [];

  constructor(
    readonly tx: Queries,
    public order: Order,
    readonly role: Role,
    readonly payments: Payments,
  ) {}

  expect(...statuses: Status[]) {
    this.check(statuses.includes(this.order.status));
  }

  check(allowed: boolean) {
    if (!allowed) throw new RequestError(OUTDATED, 409);
  }

  async update(changes: Partial<Order>) {
    this.order = await updateOrder(this.tx, this.order, changes);
  }

  /** Añade una entrada al historial. */
  log(type: EventType, text = "", data: EventData = {}, author = this.role) {
    return insertEvent(this.tx, this.order.id, { type, author, text, data });
  }

  /** Impide que se pague en una página abierta antes del cambio. */
  async closeCheckout() {
    if (!this.order.checkoutSession) return;
    const session = await this.payments.close(this.order.checkoutSession);
    if (session?.status === "paid") throw new PaidMeanwhile(session);
  }

  async refund(cents: number) {
    const { paymentIntent, refundedCents } = this.order;
    await this.payments.refund(paymentIntent!, cents, `pago-${paymentIntent}-devolucion-${refundedCents}-${cents}`);
    await this.update({ refundedCents: refundedCents + cents });
    await this.log("refund", "", { cents });
  }
}

export async function perform(db: Db, payments: Payments, role: Role, token: string, action: Action): Promise<Outcome> {
  if (role === "client" && ADMIN_ONLY.includes(action.action)) throw new RequestError("No puedes hacer esto.", 403);
  try {
    return await db.transaction(async (tx) => {
      const work = new Work(tx, await lockOrder(tx, token), role, payments);
      await run(work, action);
      return { order: work.order, mails: work.mails };
    });
  } catch (error) {
    if (!(error instanceof PaidMeanwhile)) throw error;
    return { ...(await applyPayment(db, payments, error.session)), notice: PAID_MEANWHILE };
  }
}

async function run(work: Work, action: Action): Promise<void> {
  const { role } = work;
  switch (action.action) {
    case "message": {
      work.check(canWrite(work.order.status));
      const event = await work.log("message", action.text);
      await attachFiles(work.tx, work.order.id, role, action.files, event);
      await work.update(role === "client" ? { unread: true } : {});
      work.mails.push((role === "client" ? adminMails : clientMails).message(work.order, action.text));
      return;
    }

    case "cancel": {
      work.check(canCancel(role, work.order.status));
      await work.closeCheckout();
      const cents = work.order.paidCents - work.order.refundedCents;
      await work.update({ status: "cancelled", checkoutSession: null });
      await work.log("cancelled", action.text, { cents });
      if (cents) await work.refund(cents);
      if (role === "client") {
        work.mails.push(clientMails.cancelled(work.order, ""), adminMails.cancelled(work.order, action.text));
      } else {
        work.mails.push(
          cents ? clientMails.cancelledRefund(work.order, cents, action.text) : clientMails.cancelled(work.order, action.text),
        );
      }
      return;
    }

    case "claim": {
      work.check(role === "client" && canClaim(work.order));
      const event = await work.log("claim", action.text);
      await attachFiles(work.tx, work.order.id, role, action.files, event);
      await work.log("dispute");
      await work.update({ status: "dispute", statusBeforeDispute: work.order.status, unread: true });
      work.mails.push(clientMails.claim(work.order, action.text), adminMails.claim(work.order, action.text));
      return;
    }

    case "price": {
      work.expect("review");
      const { pieceCents, shippingCents, text } = action;
      const priceEvent = await work.log("price", text, { pieceCents, shippingCents });
      await work.update({ status: "payment", pieceCents, shippingCents, priceEvent });
      work.mails.push(clientMails.price(work.order, text));
      return;
    }

    case "void-price": {
      work.expect("payment");
      await work.closeCheckout();
      const cents = totalCents(work.order);
      await work.log("price-void", action.text, { cents });
      await work.update({
        status: "review",
        pieceCents: null,
        shippingCents: null,
        priceEvent: null,
        checkoutSession: null,
      });
      work.mails.push(clientMails.priceVoid(work.order, cents, action.text));
      return;
    }

    case "produce":
      work.expect("paid");
      await work.update({ status: "production" });
      await work.log("production");
      work.mails.push(clientMails.production(work.order));
      return;

    case "ship":
      work.expect("production");
      await work.update({ status: "shipped", trackingUrl: action.url });
      await work.log("shipping", "", { url: action.url });
      work.mails.push(clientMails.shipping(work.order));
      return;

    case "change-tracking":
      work.expect("shipped");
      await work.update({ trackingUrl: action.url });
      await work.log("tracking", "", { url: action.url });
      work.mails.push(clientMails.shipping(work.order, true));
      return;

    case "finish": {
      work.expect("shipped");
      const finishedAt = new Date();
      await work.update({ status: "finished", finishedAt, repeating: false });
      await work.log("finished", "", { claimUntil: claimDeadline(finishedAt) });
      work.mails.push(clientMails.finished(work.order));
      return;
    }

    case "resolve":
      work.expect("dispute");
      return resolve(work, action);

    case "seen":
      // No cuenta como actividad: solo quita el aviso de mensaje nuevo.
      await work.tx.query("update orders set unread = false where id = $1", [work.order.id]);
      work.order.unread = false;
      return;
  }
}

async function resolve(work: Work, { how, cents, text }: Extract<Action, { action: "resolve" }>): Promise<void> {
  const previous = work.order.statusBeforeDispute!;
  await work.log("resolution", text, { resolution: how });

  if (how === "continue") {
    await work.update({ status: previous, statusBeforeDispute: null, resolution: how });
    work.mails.push(clientMails.claimContinues(work.order, text));
    return;
  }

  if (how === "repeat") {
    await work.update({
      status: "production",
      statusBeforeDispute: null,
      resolution: how,
      repeating: true,
      trackingUrl: null,
      finishedAt: null,
    });
    await work.log("production", "", { repeat: true });
    work.mails.push(clientMails.claimRepeats(work.order, text));
    return;
  }

  const left = work.order.paidCents - work.order.refundedCents;
  if (!cents || cents > left) throw new RequestError("No puedes devolver más de lo que ha pagado.");
  await work.refund(cents);
  const everything = cents === left;
  await work.update({ status: everything ? "cancelled" : previous, statusBeforeDispute: null, resolution: how });
  if (everything) await work.log("cancelled", "", { cents });
  work.mails.push(clientMails.claimRefund(work.order, cents, text));
}

/** Guarda los datos de envío y factura y abre la página de pago. Sin `url`, el pedido ya estaba pagado. */
export async function openCheckout(
  db: Db,
  payments: Payments,
  token: string,
  data: Checkout,
  origin: string,
): Promise<Outcome & { url?: string }> {
  try {
    return await db.transaction(async (tx) => {
      const work = new Work(tx, await lockOrder(tx, token), "client", payments);
      work.expect("payment");
      await work.closeCheckout();
      const { id, url } = await payments.open(work.order, `${origin}/pedidos/${token}`);
      work.order = await updateOrder(tx, work.order, { ...data, checkoutSession: id });
      return { order: work.order, mails: [], url };
    });
  } catch (error) {
    if (!(error instanceof PaidMeanwhile)) throw error;
    return applyPayment(db, payments, error.session);
  }
}

/** Pregunta a Stripe si ha llegado el pago de la última página abierta. */
export async function checkPayment(db: Db, payments: Payments, order: Order): Promise<Outcome> {
  if (order.status !== "payment" || !order.checkoutSession) return { order, mails: [] };
  const session = await payments.find(order.checkoutSession);
  return session?.status === "paid" ? applyPayment(db, payments, session) : { order, mails: [] };
}

/**
 * Apunta un pago. Puede llegar varias veces (Stripe avisa y el navegador también pregunta) y solo cuenta la primera.
 * Si el precio ya no vale o el pedido está pagado o cancelado, se devuelve entero.
 */
export async function applyPayment(db: Db, payments: Payments, session: Session): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const work = new Work(tx, await lockOrder(tx, session.token), "client", payments);
    const { order } = work;
    const { paymentIntent, cents, priceEvent } = session;
    const [returned] = await tx.query(
      "select 1 from order_events where order_id = $1 and type = 'payment-returned' and data->>'paymentIntent' = $2",
      [order.id, paymentIntent],
    );
    if (order.paymentIntent === paymentIntent || returned) return { order, mails: [] };

    if (order.status === "payment" && order.priceEvent === priceEvent) {
      await work.update({ status: "paid", paidCents: cents, paymentIntent, checkoutSession: null });
      await work.log("payment", "", { cents });
      work.mails.push(clientMails.payment(work.order), adminMails.payment(work.order));
    } else {
      await payments.refund(paymentIntent, cents, `pago-${paymentIntent}-devuelto`);
      await work.log("payment-returned", "", { cents, paymentIntent });
      work.mails.push(clientMails.paymentReturned(order, cents));
    }
    return { order: work.order, mails: work.mails };
  });
}
