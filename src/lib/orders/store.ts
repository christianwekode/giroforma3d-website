import { randomBytes } from "node:crypto";
import type { Db, Queries } from "../db/connect";
import type { PrintOptions } from "../options";
import { RequestError } from "../requests/receive";
import type { Billing, Delivery } from "./schema";
import type { Estimate, EventData, EventType, Model, Resolution, Role, Status } from "./types";

/** Una fila de `orders`. */
export interface Order {
  id: number;
  token: string;
  accessKey: string;
  status: Status;
  name: string;
  email: string;
  phone: string;
  options: PrintOptions;
  model: Model;
  estimate: Estimate | null;
  approxCents: number | null;
  pieceCents: number | null;
  shippingCents: number | null;
  /** Entrada del historial con el precio en vigor. */
  priceEvent: number | null;
  delivery: Delivery | null;
  billing: Billing | null;
  checkoutSession: string | null;
  paymentIntent: string | null;
  paidCents: number;
  refundedCents: number;
  trackingUrl: string | null;
  finishedAt: Date | null;
  statusBeforeDispute: Status | null;
  resolution: Resolution | null;
  repeating: boolean;
  unread: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderEvent {
  id: number;
  type: EventType;
  author: Role;
  text: string;
  data: EventData;
  createdAt: Date;
}

type NewOrder = Pick<Order, "name" | "email" | "phone" | "options" | "model" | "estimate" | "approxCents">;

/** 128 bits al azar: 22 caracteres imposibles de adivinar. */
export const randomId = (bytes = 16) => randomBytes(bytes).toString("base64url");

export async function insertOrder(tx: Queries, order: NewOrder): Promise<Order> {
  const { name, email, phone, options, model, estimate, approxCents } = order;
  const [created] = await tx.query<Order>(
    `insert into orders (token, access_key, name, email, phone, options, model, estimate, approx_cents)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
    [randomId(), randomId(24), name, email, phone, json(options), json(model), estimate && json(estimate), approxCents],
  );
  return created;
}

const NOT_FOUND = "No encontramos este pedido.";

export async function findOrder(db: Queries, token: string): Promise<Order> {
  const [order] = await db.query<Order>("select * from orders where token = $1", [token]);
  if (!order) throw new RequestError(NOT_FOUND, 404);
  return order;
}

/** Lee el pedido y no deja que nadie más lo cambie hasta que termine la transacción. */
export async function lockOrder(tx: Queries, token: string): Promise<Order> {
  const [order] = await tx.query<Order>("select * from orders where token = $1 for update", [token]);
  if (!order) throw new RequestError(NOT_FOUND, 404);
  return order;
}

export async function updateOrder(tx: Queries, order: Order, changes: Partial<Order>): Promise<Order> {
  const names = Object.keys(changes);
  const columns = names.map((name, i) => `${name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)} = $${i + 2}`);
  const values = Object.values(changes).map((value) =>
    value && typeof value === "object" && !(value instanceof Date) ? json(value) : value,
  );
  const [updated] = await tx.query<Order>(
    `update orders set ${[...columns, "updated_at = now()"].join(", ")} where id = $1 returning *`,
    [order.id, ...values],
  );
  return updated;
}

interface NewEvent {
  type: EventType;
  author: Role;
  text?: string;
  data?: EventData;
}

export async function insertEvent(tx: Queries, orderId: number, event: NewEvent): Promise<number> {
  const { type, author, text = "", data = {} } = event;
  const [{ id }] = await tx.query<{ id: number }>(
    "insert into order_events (order_id, type, author, text, data) values ($1, $2, $3, $4, $5) returning id",
    [orderId, type, author, text, json(data)],
  );
  return id;
}

export const listEvents = (db: Queries, orderId: number) =>
  db.query<OrderEvent>("select * from order_events where order_id = $1 order by id", [orderId]);

export type OrderSummary = Pick<
  Order,
  | "id" | "token" | "status" | "name" | "email" | "options" | "model" | "approxCents" | "pieceCents" | "shippingCents"
  | "unread" | "updatedAt"
> & { file: string };

/** Los más recientes primero. */
export const listOrders = (db: Db) =>
  db.query<OrderSummary>(
    `select o.id, o.token, o.status, o.name, o.email, o.options, o.model, o.approx_cents, o.piece_cents,
            o.shipping_cents, o.unread, o.updated_at, f.name as file
     from orders o left join order_files f on f.order_id = o.id and f.kind = 'model'
     order by o.updated_at desc limit 1000`,
  );

const json = (value: unknown) => JSON.stringify(value);
