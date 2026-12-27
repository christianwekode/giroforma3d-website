import type { Db } from "../db/connect";
import { deliverMails } from "../mail/order-mail";
import type { Outcome } from "./actions";
import type { OrderView, Role } from "./types";
import { viewOrder } from "./view";

/** Respuesta a cualquier cambio: cómo queda el pedido y, si hace falta, algo que contar a quien lo ha hecho. */
export interface ChangeAnswer {
  order: OrderView;
  notice?: string;
}

/** Envía los correos de un cambio ya guardado y responde con el pedido al día. */
export async function finishChange(db: Db, request: Request, role: Role, outcome: Outcome): Promise<ChangeAnswer> {
  const sent = await deliverMails(outcome, siteOrigin(request)).catch((error) => {
    console.error("No se han podido preparar los correos:", error);
    return false;
  });
  const failed = !sent && role === "admin" ? "El cambio está hecho, pero el correo al cliente no ha salido." : undefined;
  return { order: await viewOrder(db, outcome.order, role), notice: outcome.notice ?? failed };
}

/** Dirección de la web para los enlaces de los correos. */
export function siteOrigin(request: Request): string {
  const { URL_WEB, VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  if (URL_WEB) return URL_WEB.replace(/\/+$/, "");
  if (VERCEL_ENV === "production" && VERCEL_PROJECT_PRODUCTION_URL) return `https://${VERCEL_PROJECT_PRODUCTION_URL}`;
  return new URL(request.url).origin;
}
