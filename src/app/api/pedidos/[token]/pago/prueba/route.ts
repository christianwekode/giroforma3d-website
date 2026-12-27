import { getDb } from "@/lib/db/connect";
import { identify } from "@/lib/orders/access";
import { applyPayment } from "@/lib/orders/actions";
import { isTestPayment, testPayments, testSession } from "@/lib/orders/payments";
import { finishChange } from "@/lib/orders/respond";
import { RequestError, respond } from "@/lib/requests/receive";

/** Da por hecho el pago sin cobrar nada. Solo existe mientras no hay clave de Stripe, fuera de la web publicada. */
export function POST(request: Request, { params }: RouteContext<"/api/pedidos/[token]/pago/prueba">) {
  return respond(async () => {
    if (!isTestPayment()) throw new RequestError("No existe.", 404);
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    if (order.status !== "payment" || !order.checkoutSession)
      throw new RequestError("Este pedido no está esperando un pago.", 409);
    return finishChange(db, request, role, await applyPayment(db, testPayments, testSession(order)));
  });
}
