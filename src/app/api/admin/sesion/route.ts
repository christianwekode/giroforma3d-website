import { z } from "zod";
import { getDb } from "@/lib/db/connect";
import { clientIp, enterAdmin } from "@/lib/orders/access";
import { receiveJson, respond } from "@/lib/requests/receive";

const loginSchema = z.object({ user: z.string().max(200), password: z.string().max(500) });

export function POST(request: Request) {
  return respond(async () => {
    const { user, password } = await receiveJson(request, loginSchema);
    return { key: await enterAdmin(await getDb(), user, password, clientIp(request)) };
  });
}
