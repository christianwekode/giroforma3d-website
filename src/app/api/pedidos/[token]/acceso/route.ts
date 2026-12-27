import { z } from "zod";
import { getDb } from "@/lib/db/connect";
import { clientIp, enterOrder } from "@/lib/orders/access";
import { receiveJson, respond } from "@/lib/requests/receive";

const accessSchema = z.object({ email: z.string().max(200) });

export function POST(request: Request, { params }: RouteContext<"/api/pedidos/[token]/acceso">) {
  return respond(async () => {
    const { token } = await params;
    const { email } = await receiveJson(request, accessSchema);
    return { key: await enterOrder(await getDb(), token, email, clientIp(request)) };
  });
}
