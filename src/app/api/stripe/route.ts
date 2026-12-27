import type Stripe from "stripe";
import { getDb } from "@/lib/db/connect";
import { deliverMails } from "@/lib/mail/order-mail";
import { applyPayment } from "@/lib/orders/actions";
import { getStripe, stripePayments } from "@/lib/orders/payments";
import { siteOrigin } from "@/lib/orders/respond";
import { RequestError, respond } from "@/lib/requests/receive";

export const maxDuration = 30;

/** Avisos de Stripe. Si algo falla se responde con error y Stripe lo vuelve a intentar. */
export function POST(request: Request) {
  return respond(async () => {
    const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
    if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET) throw new Error("Falta STRIPE_SECRET_KEY o STRIPE_WEBHOOK_SECRET.");
    const body = await request.text();
    const signature = request.headers.get("stripe-signature") ?? "";
    let event: Stripe.Event;
    try {
      event = getStripe().webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET);
    } catch {
      throw new RequestError("Firma incorrecta.");
    }
    if (event.type !== "checkout.session.completed") return;

    const payments = stripePayments(getStripe());
    const session = await payments.find(event.data.object.id);
    if (session?.status !== "paid") return;
    const outcome = await applyPayment(await getDb(), payments, session);
    await deliverMails(outcome, siteOrigin(request)).catch((error) => console.error("No se han enviado los correos:", error));
  });
}
