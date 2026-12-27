import { getDb } from "@/lib/db/connect";
import { identify } from "@/lib/orders/access";
import { checkPayment, openCheckout } from "@/lib/orders/actions";
import { getPayments } from "@/lib/orders/payments";
import { finishChange } from "@/lib/orders/respond";
import { checkoutSchema } from "@/lib/orders/schema";
import { receiveJson, respond, RequestError } from "@/lib/requests/receive";

export const maxDuration = 30;

type Context = RouteContext<"/api/pedidos/[token]/pago">;

/** Guarda los datos de envío y factura y devuelve la dirección de la página de pago. */
export function POST(request: Request, { params }: Context) {
  return respond(async () => {
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    if (role !== "client") throw new RequestError("Solo puede pagar el cliente.", 403);
    const data = await receiveJson(request, checkoutSchema);
    const outcome = await openCheckout(db, getPayments(), order.token, data, new URL(request.url).origin);
    return { ...(await finishChange(db, request, role, outcome)), url: outcome.url };
  });
}

/** Al volver de la página de pago, comprueba si ha llegado sin esperar al aviso de Stripe. */
export function PUT(request: Request, { params }: Context) {
  return respond(async () => {
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    return finishChange(db, request, role, await checkPayment(db, getPayments(), order));
  });
}
