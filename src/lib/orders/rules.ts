import { addDays, dayOf } from "../format";
import type { Role, Status } from "./types";

/** Días para reclamar desde que el pedido se marca como finalizado. */
const CLAIM_DAYS = 14;

interface OrderState {
  status: Status;
  finishedAt: Date | null;
}

export const orderNumber = (id: number) => String(id).padStart(4, "0");

/** Último día para reclamar, como `2027-01-14`. */
export const claimDeadline = (finishedAt: Date) => addDays(dayOf(finishedAt), CLAIM_DAYS);

const CANCELLABLE: Record<Role, Status[]> = {
  client: ["review", "payment"],
  admin: ["review", "payment", "paid", "production"],
};

export const canCancel = (role: Role, status: Status) => CANCELLABLE[role].includes(status);

export function canClaim({ status, finishedAt }: OrderState, now = new Date()): boolean {
  if (status === "finished") return finishedAt !== null && dayOf(now) <= claimDeadline(finishedAt);
  return status === "paid" || status === "production" || status === "shipped";
}

export const canWrite = (status: Status) => status !== "cancelled";
