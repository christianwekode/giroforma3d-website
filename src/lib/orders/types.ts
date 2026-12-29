import type { PrintOptions } from "../options";
import type { Billing, Delivery } from "./schema";

/** En el orden en el que avanza un pedido. Los dos últimos quedan fuera del recorrido normal. */
export const STATUS_IDS = [
  "review",
  "payment",
  "paid",
  "production",
  "shipped",
  "finished",
  "dispute",
  "cancelled",
] as const;
export type Status = (typeof STATUS_IDS)[number];

export const STATUS_NAMES: Record<Status, string> = {
  review: "En revisión",
  payment: "Pago pendiente",
  paid: "Pagado",
  production: "En fabricación",
  shipped: "Enviado",
  finished: "Finalizado",
  dispute: "En disputa",
  cancelled: "Cancelado",
};

export type Role = "client" | "admin";

export type EventType =
  | "request"
  | "message"
  | "price"
  | "price-void"
  | "payment"
  | "payment-returned"
  | "production"
  | "shipping"
  | "tracking"
  | "finished"
  | "claim"
  | "dispute"
  | "resolution"
  | "refund"
  | "cancelled";

export type Resolution = "continue" | "repeat" | "refund";

/** Datos propios de cada tipo de cambio. Los importes van en céntimos. */
export interface EventData {
  pieceCents?: number;
  shippingCents?: number;
  /** Importe pagado, devuelto, anulado o aproximado. */
  cents?: number;
  /** Seguimiento del envío. */
  url?: string;
  /** Se vuelve a fabricar por una reclamación. */
  repeat?: boolean;
  resolution?: Resolution;
  /** Último día para reclamar, como `2027-01-14`. */
  claimUntil?: string;
  paymentIntent?: string;
}

export interface FileView {
  id: string;
  name: string;
  /** Solo en las imágenes que se pueden enseñar en la página. */
  image: boolean;
  size: number;
}

export interface EventView {
  id: number;
  type: EventType;
  author: Role;
  /** Fecha en formato ISO. */
  at: string;
  text: string;
  data: EventData;
  files: FileView[];
}

export interface Model {
  size: [number, number, number];
  volume: number;
  pieces: number;
}

/** Peso y tiempo de una unidad. */
export interface Estimate {
  grams: number;
  supportGrams: number;
  seconds: number;
  /**
   * Lo que tarda la impresora en prepararse para cada tanda, y cuántas unidades caben en una. Solo lo da el
   * laminado en el servidor: el del navegador ya lleva el arranque dentro de `seconds`.
   */
  preparation?: { seconds: number; perBed: number };
}

/** El pedido tal como lo recibe el navegador. */
export interface OrderView {
  role: Role;
  token: string;
  number: string;
  status: Status;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  options: PrintOptions;
  model: Model;
  estimate: Estimate | null;
  file: FileView;
  approxCents: number | null;
  price: { event: number; pieceCents: number; shippingCents: number; totalCents: number } | null;
  paidCents: number;
  refundedCents: number;
  delivery: Delivery | null;
  billing: Billing | null;
  trackingUrl: string | null;
  /** Último día para reclamar, si ya está finalizado. */
  claimUntil: string | null;
  /** Se está fabricando otra vez por una reclamación. */
  repeating: boolean;
  resolution: Resolution | null;
  /** Se ha abierto el pago y todavía no se sabe si ha llegado. */
  checkoutOpen: boolean;
  can: { write: boolean; cancel: boolean; claim: boolean };
  unread: boolean;
  events: EventView[];
}

/** Lo que se ve de cada pedido en el listado. */
export interface OrderRow {
  token: string;
  number: string;
  status: Status;
  name: string;
  email: string;
  file: string;
  options: PrintOptions;
  pieces: number;
  cents: number | null;
  updatedAt: string;
  unread: boolean;
}
