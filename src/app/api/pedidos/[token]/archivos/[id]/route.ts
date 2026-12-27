import { getDb } from "@/lib/db/connect";
import { identify } from "@/lib/orders/access";
import { receivePart } from "@/lib/orders/files";
import { respond } from "@/lib/requests/receive";

export const maxDuration = 30;

export function PUT(request: Request, { params }: RouteContext<"/api/pedidos/[token]/archivos/[id]">) {
  return respond(async () => {
    const db = await getDb();
    const { token, id } = await params;
    const { order, role } = await identify(db, request, token);
    const part = Number(new URL(request.url).searchParams.get("parte") ?? 0);
    const content = new Uint8Array(await request.arrayBuffer());
    await receivePart(db, { orderId: order.id, author: role, id, part }, content);
  });
}
