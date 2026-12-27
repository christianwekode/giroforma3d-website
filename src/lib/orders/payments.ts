import Stripe from "stripe";
import { describeOptions, describeQuantity } from "../options";
import { RequestError } from "../requests/receive";
import { orderNumber } from "./rules";
import { randomId, type Order } from "./store";

/** Una página de pago abierta en Stripe. */
export interface Session {
  id: string;
  status: "open" | "paid" | "expired";
  /** De qué pedido es y con qué entrada de precio se abrió. */
  token: string;
  priceEvent: number;
  cents: number;
  paymentIntent: string;
}

export interface Payments {
  open(order: Order, page: string): Promise<{ id: string; url: string }>;
  find(id: string): Promise<Session | undefined>;
  /** Cierra la página para que ya no se pueda pagar. Devuelve cómo ha quedado. */
  close(id: string): Promise<Session | undefined>;
  /** `key` evita devolver dos veces lo mismo si se repite la petición. */
  refund(paymentIntent: string, cents: number, key: string): Promise<void>;
}

const TEST_PREFIX = "prueba_";

/** Sin clave de Stripe se puede probar el recorrido con un pago de mentira, pero nunca en la web publicada. */
export function isTestPayment(): boolean {
  const { STRIPE_SECRET_KEY, PAGO_SIMULADO, NODE_ENV, VERCEL_ENV } = process.env;
  if (STRIPE_SECRET_KEY || VERCEL_ENV === "production") return false;
  return NODE_ENV === "development" || PAGO_SIMULADO === "1";
}

export function getPayments(): Payments {
  if (process.env.STRIPE_SECRET_KEY) return stripePayments(getStripe());
  return isTestPayment() ? testPayments : missingPayments;
}

let stripe: Stripe | undefined;
export function getStripe(): Stripe {
  stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { maxNetworkRetries: 2, timeout: 15_000 });
  return stripe;
}

export function stripePayments(api: Stripe): Payments {
  const read = (session: Stripe.Checkout.Session): Session | undefined => {
    const { pedido, precio } = session.metadata ?? {};
    // En la misma cuenta de Stripe puede haber pagos que no son de esta web.
    if (!pedido || !precio) return undefined;
    const intent = session.payment_intent;
    return {
      id: session.id,
      status: session.payment_status === "paid" ? "paid" : session.status === "open" ? "open" : "expired",
      token: pedido,
      priceEvent: Number(precio),
      cents: session.amount_total ?? 0,
      paymentIntent: (typeof intent === "string" ? intent : intent?.id) ?? "",
    };
  };
  const find = async (id: string) => {
    try {
      return read(await api.checkout.sessions.retrieve(id));
    } catch (error) {
      // Se abrió con otra clave de Stripe o con el pago de prueba.
      if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return undefined;
      throw error;
    }
  };

  return {
    find,
    async open(order, page) {
      const title = `Pedido ${orderNumber(order.id)}`;
      const line = (name: string, cents: number, description?: string) => ({
        quantity: 1,
        price_data: { currency: "eur", unit_amount: cents, product_data: { name, description } },
      });
      const { options, model } = order;
      const session = await api.checkout.sessions.create({
        mode: "payment",
        locale: "es",
        // Solo tarjeta: así cualquier devolución vuelve a la misma tarjeta.
        allowed_payment_method_types: ["card"],
        customer_email: order.email,
        client_reference_id: orderNumber(order.id),
        line_items: [
          line(
            `${title}, impresión 3D`,
            order.pieceCents!,
            `${describeQuantity(options.quantity, model.pieces)}, ${describeOptions(options)}`,
          ),
          ...(order.shippingCents ? [line("Envío", order.shippingCents)] : []),
        ],
        payment_intent_data: { description: title },
        metadata: { pedido: order.token, precio: String(order.priceEvent) },
        success_url: `${page}?pago=hecho`,
        cancel_url: `${page}?pago=sin-terminar`,
      });
      return { id: session.id, url: session.url! };
    },
    async close(id) {
      try {
        return read(await api.checkout.sessions.expire(id));
      } catch {
        // Stripe no deja cerrar las que ya están pagadas o caducadas.
        return find(id);
      }
    },
    async refund(paymentIntent, cents, key) {
      if (paymentIntent.startsWith(TEST_PREFIX)) return;
      try {
        await api.refunds.create({ payment_intent: paymentIntent, amount: cents }, { idempotencyKey: key });
      } catch (error) {
        console.error("Stripe no ha hecho la devolución:", error);
        throw new RequestError("Stripe no ha podido devolver el dinero y no hemos cambiado nada. Vuelve a intentarlo.", 502);
      }
    },
  };
}

/** No cobra nada: abre una página de la propia web con un botón para dar el pago por hecho. */
export const testPayments: Payments = {
  open: async (_order, page) => ({ id: TEST_PREFIX + randomId(), url: `${page}/pago/prueba` }),
  find: async () => undefined,
  close: async () => undefined,
  refund: async () => {},
};

export const testSession = (order: Order): Session => ({
  id: order.checkoutSession!,
  status: "paid",
  token: order.token,
  priceEvent: order.priceEvent!,
  cents: order.pieceCents! + order.shippingCents!,
  paymentIntent: TEST_PREFIX + randomId(),
});

const missing = async (): Promise<never> => {
  console.error("Falta configurar el pago: define STRIPE_SECRET_KEY.");
  throw new RequestError("El pago con tarjeta todavía no está disponible. Escríbenos y lo resolvemos.", 503);
};
const missingPayments: Payments = { open: missing, find: missing, close: missing, refund: missing };
