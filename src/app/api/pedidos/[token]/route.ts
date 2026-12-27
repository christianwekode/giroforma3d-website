import { getDb } from "@/lib/db/connect";
import { identify } from "@/lib/orders/access";
import { perform } from "@/lib/orders/actions";
import { getPayments } from "@/lib/orders/payments";
import { finishChange } from "@/lib/orders/respond";
import { actionSchema } from "@/lib/orders/schema";
import { viewOrder } from "@/lib/orders/view";
import { receiveJson, respond } from "@/lib/requests/receive";

export const maxDuration = 30;

type Context = RouteContext<"/api/pedidos/[token]">;

export function GET(request: Request, { params }: Context) {
  return respond(async () => {
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    return { order: await viewOrder(db, order, role) };
  });
}

/** Cambia el pedido: escribir, cancelar, poner precio, avanzar de estado… */
export function POST(request: Request, { params }: Context) {
  return respond(async () => {
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    const action = await receiveJson(request, actionSchema);
    return finishChange(db, request, role, await perform(db, getPayments(), role, order.token, action));
  });
}
