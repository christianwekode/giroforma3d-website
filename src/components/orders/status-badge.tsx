import { STATUS_NAMES, type Status } from "@/lib/orders/types";

const COLORS: Record<Status, { pill: string; dot: string }> = {
  review: { pill: "bg-hover text-ink", dot: "bg-field" },
  payment: { pill: "bg-accent-soft text-accent-text", dot: "bg-accent" },
  paid: { pill: "bg-success-soft text-success-text", dot: "bg-success" },
  production: { pill: "bg-blue-soft text-blue-text", dot: "bg-blue" },
  shipped: { pill: "bg-violet-soft text-violet-text", dot: "bg-violet" },
  finished: { pill: "bg-success-text text-white", dot: "bg-white" },
  dispute: { pill: "bg-error-soft text-error-text", dot: "bg-error" },
  cancelled: { pill: "bg-white text-muted outline-1 -outline-offset-1 outline-line", dot: "bg-placeholder" },
};

export function StatusBadge({ status }: { status: Status }) {
  const { pill, dot } = COLORS[status];
  return (
    <span className={`type-label-small inline-flex shrink-0 items-center gap-2 self-start rounded-full py-2 pr-3.5 pl-3 whitespace-nowrap ${pill}`}>
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {STATUS_NAMES[status]}
    </span>
  );
}
