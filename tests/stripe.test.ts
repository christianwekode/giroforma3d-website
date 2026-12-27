import Stripe from "stripe";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/stripe/route";
import type { Db } from "@/lib/db/connect";
import { openLocal } from "@/lib/db/local";
import { sendMail } from "@/lib/mail/send";
import { openCheckout, perform } from "@/lib/orders/actions";
import { createOrder } from "@/lib/orders/create";
import { getPayments, isTestPayment, stripePayments } from "@/lib/orders/payments";
import { checkoutSchema } from "@/lib/orders/schema";
import { findOrder } from "@/lib/orders/store";

const { db: shared, api } = vi.hoisted(() => ({ db: {} as { current?: Db }, api: { current: undefined as unknown } }));
vi.mock("@/lib/db/connect", async (load) => ({ ...(await load<object>()), getDb: async () => shared.current }));
vi.mock("@/lib/orders/payments", async (load) => ({ ...(await load<object>()), getStripe: () => api.current }));
vi.mock("@/lib/mail/send", () => ({ sendMail: vi.fn(async () => {}) }));

const SECRET = "whsec_prueba";
const stripe = new Stripe("sk_test_prueba");
let session: Record<string, unknown>;

const address = { street: "Calle Mayor 12", extra: "", postalCode: "28013", city: "Madrid", province: "Madrid", country: "España" };
const checkout = checkoutSchema.parse({
  delivery: { name: "Marta Ruiz", phone: "600123456", ...address },
  billing: { kind: "person", nif: "", address: null },
});

beforeAll(async () => {
  shared.current = await openLocal("memory://");
});
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_prueba");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  api.current = stripe;
  vi.spyOn(stripe.checkout.sessions, "create").mockImplementation((async (params: Stripe.Checkout.SessionCreateParams) => {
    session = { id: "cs_1", url: "https://checkout.stripe.example", status: "open", payment_status: "unpaid", metadata: params.metadata, amount_total: 2110 };
    return session;
  }) as never);
  vi.spyOn(stripe.checkout.sessions, "retrieve").mockImplementation((async () => session) as never);
});

async function orderToPay() {
  const db = shared.current!;
  const { order } = await createOrder(db, {
    data: {
      name: "Marta Ruiz",
      email: "marta@example.com",
      phone: "",
      comments: "",
      options: { material: "PLA", color: "naranja", finish: "estandar", infill: 20, quantity: 2 },
      model: { size: [84, 78, 96], volume: 100_000, pieces: 1 },
      estimate: null,
    },
    file: { filename: "pieza.stl", content: Buffer.from("solid") },
    approxCents: null,
  });
  const payments = stripePayments(stripe);
  await perform(db, payments, "admin", order.token, { action: "price", pieceCents: 1520, shippingCents: 590, text: "" });
  await openCheckout(db, payments, order.token, checkout, "http://localhost:3000");
  return order.token;
}

function notify(signature?: string) {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object: { id: "cs_1" } } });
  const header = signature ?? stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return POST(new Request("http://localhost/api/stripe", { method: "POST", body: payload, headers: { "stripe-signature": header } }));
}

describe("Stripe", () => {
  it("apunta el pago cuando llega el aviso firmado, y una sola vez", async () => {
    const token = await orderToPay();
    Object.assign(session, { status: "complete", payment_status: "paid", payment_intent: "pi_1" });
    expect((await notify()).status).toBe(200);
    expect((await notify()).status).toBe(200);
    expect(await findOrder(shared.current!, token)).toMatchObject({ status: "paid", paidCents: 2110, paymentIntent: "pi_1" });
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("no hace caso a avisos sin firmar ni a pagos sin terminar", async () => {
    const token = await orderToPay();
    expect((await notify("t=1,v1=inventada")).status).toBe(400);
    expect((await notify()).status).toBe(200);
    expect((await findOrder(shared.current!, token)).status).toBe("payment");
  });

  it("cobra pieza y envío por separado y vuelve a la página del pedido", async () => {
    const token = await orderToPay();
    const [params] = vi.mocked(stripe.checkout.sessions.create).mock.lastCall!;
    expect(params!.line_items!.map((item) => item.price_data!.unit_amount)).toEqual([1520, 590]);
    expect(params!.success_url).toBe(`http://localhost:3000/pedidos/${token}?pago=hecho`);
  });

  it("el pago de prueba no existe en la web publicada ni con clave de Stripe", async () => {
    vi.stubEnv("PAGO_SIMULADO", "1");
    expect(isTestPayment()).toBe(false);
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(isTestPayment()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isTestPayment()).toBe(false);
    await expect(getPayments().find("cs_1")).rejects.toMatchObject({ status: 503 });
  });
});
