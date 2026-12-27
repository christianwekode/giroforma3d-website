import { getDb } from "@/lib/db/connect";
import { identify } from "@/lib/orders/access";
import { startAttachment } from "@/lib/orders/files";
import { newFileSchema } from "@/lib/orders/schema";
import { receiveJson, respond } from "@/lib/requests/receive";

/** Reserva un archivo adjunto. El contenido se manda después en trozos. */
export function POST(request: Request, { params }: RouteContext<"/api/pedidos/[token]/archivos">) {
  return respond(async () => {
    const db = await getDb();
    const { order, role } = await identify(db, request, (await params).token);
    return startAttachment(db, order.id, role, await receiveJson(request, newFileSchema));
  });
}
