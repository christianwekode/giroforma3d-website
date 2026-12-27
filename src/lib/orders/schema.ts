import { z } from "zod";
import { line } from "../requests/schema";
import { nifProblem } from "./nif";
import { PROVINCES } from "./provinces";

/** Lo que se puede hacer con un pedido. Lo comparten los formularios y el servidor. */

export const MAX_FILES = 10;
export const MAX_TEXT = 3000;
/** Lo mínimo que cobra Stripe en euros. */
export const MIN_CHARGE_CENTS = 50;
const MAX_CENTS = 9_999_999;

const text = z.string().trim().max(MAX_TEXT);
const files = z.array(z.string().max(40)).max(MAX_FILES);
const cents = z.number().int().max(MAX_CENTS);

export function isTrackingUrl(value: string): boolean {
  return value.length <= 1000 && /^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(value) && URL.canParse(value);
}
const trackingUrl = z.string().trim().refine(isTrackingUrl);

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("message"), text, files }).refine((data) => data.text || data.files.length),
  z.object({ action: z.literal("cancel"), text }),
  z.object({ action: z.literal("claim"), text: text.min(1), files }),
  z
    .object({ action: z.literal("price"), pieceCents: cents.min(1), shippingCents: cents.min(0), text })
    .refine((data) => data.pieceCents + data.shippingCents >= MIN_CHARGE_CENTS),
  z.object({ action: z.literal("void-price"), text }),
  z.object({ action: z.literal("produce") }),
  z.object({ action: z.literal("ship"), url: trackingUrl }),
  z.object({ action: z.literal("change-tracking"), url: trackingUrl }),
  z.object({ action: z.literal("finish") }),
  z.object({
    action: z.literal("resolve"),
    how: z.enum(["continue", "repeat", "refund"]),
    cents: cents.min(1).optional(),
    text: text.min(1),
  }),
  z.object({ action: z.literal("seen") }),
]);
export type Action = z.infer<typeof actionSchema>;

const required = (message: string, max = 120) => line.pipe(z.string().min(1, message).max(max, "Es demasiado largo"));

const address = {
  street: required("Escribe la dirección", 200),
  extra: line.pipe(z.string().max(120, "Es demasiado largo")),
  postalCode: line.pipe(z.string().regex(/^\d{5}$/, "El código postal tiene 5 cifras")),
  city: required("Escribe la ciudad"),
  province: z.enum(PROVINCES, "Elige la provincia"),
  country: z.literal("España"),
};

/** Teléfono de España, con o sin prefijo. Se guarda como `600 123 456`. */
const phone = line.transform((value) => value.replace(/[\s.()-]/g, "").replace(/^(\+|00)34/, "")).pipe(
  z
    .string()
    .regex(/^[6-9]\d{8}$/, "Escribe un teléfono de 9 cifras")
    .transform((digits) => digits.replace(/(\d{3})(?=\d)/g, "$1 ")),
);

const nif = line
  .transform((value) => value.replace(/[\s.-]/g, "").toUpperCase())
  .superRefine((value, context) => {
    const message = value && nifProblem(value);
    if (message) context.addIssue({ code: "custom", message });
  });

const deliverySchema = z.object({ name: required("Escribe tu nombre y apellidos"), phone, ...address });

const billingSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("person"), nif, address: z.object(address).nullable() }),
  z.object({
    kind: z.literal("company"),
    name: required("Escribe la razón social", 200),
    nif: nif.pipe(z.string().min(1, "Escribe el NIF de la empresa")),
    address: z.object(address).nullable(),
  }),
]);

/** Sin `address`, la factura lleva la dirección de envío. */
export const checkoutSchema = z.object({ delivery: deliverySchema, billing: billingSchema });

export type Checkout = z.infer<typeof checkoutSchema>;
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type Delivery = Checkout["delivery"];
export type Billing = Checkout["billing"];
export type Address = Omit<Delivery, "name" | "phone">;

export const newFileSchema = z.object({
  name: line.pipe(z.string().min(1).max(200)),
  type: line.pipe(z.string().max(120)),
  size: z.number().int().min(1),
});
