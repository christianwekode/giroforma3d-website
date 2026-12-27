import { getDb } from "@/lib/db/connect";
import { requireAdmin } from "@/lib/orders/access";
import { listOrders } from "@/lib/orders/store";
import { toRow } from "@/lib/orders/view";
import { respond } from "@/lib/requests/receive";

export function GET(request: Request) {
  return respond(async () => {
    requireAdmin(request);
    return { orders: (await listOrders(await getDb())).map(toRow) };
  });
}
