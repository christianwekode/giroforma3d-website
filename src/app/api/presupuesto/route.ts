import { getDb } from "@/lib/db/connect";
import { deliverMails } from "@/lib/mail/order-mail";
import { clientIp, limitRequests } from "@/lib/orders/access";
import { createOrder } from "@/lib/orders/create";
import { siteOrigin } from "@/lib/orders/respond";
import { toPricing } from "@/lib/pricing/config";
import { loadConfig } from "@/lib/pricing/load";
import { calculateQuote } from "@/lib/pricing/quote";
import { RequestError, receiveRequest, respond } from "@/lib/requests/receive";
import { quoteRequestSchema, type QuoteAnswer } from "@/lib/requests/schema";

export const maxDuration = 30;

const TOO_MANY = "Has enviado muchas solicitudes seguidas. Vuelve a intentarlo dentro de una hora o escríbenos por correo.";

export function POST(request: Request) {
  return respond(async (): Promise<QuoteAnswer | void> => {
    const received = await receiveRequest(request, quoteRequestSchema);
    if (!received) return;
    const { data, file, preview } = received;
    if (!file) throw new RequestError("Falta el archivo 3D.");
    const db = await getDb();
    await limitRequests(db, `request:${clientIp(request)}`, 10, 60, TOO_MANY);

    // El precio se vuelve a calcular aquí con las tarifas del servidor.
    const quote = data.estimate && calculateQuote(data.estimate, data.options, toPricing(await loadConfig()));
    const approxCents = quote && Math.round(quote.total * 100);
    const outcome = await createOrder(db, { data, file, preview, approxCents });
    const mailed = await deliverMails(outcome, siteOrigin(request), file).catch((error) => {
      console.error("No se han podido preparar los correos:", error);
      return false;
    });
    // El pedido ya está guardado: si el correo no sale, quien lo envía todavía puede entrar con el enlace.
    return mailed ? { mailed } : { mailed, path: `/pedidos/${outcome.order.token}` };
  });
}
