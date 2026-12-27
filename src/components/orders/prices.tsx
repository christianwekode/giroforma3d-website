import type { ReactNode } from "react";
import { formatCents } from "@/lib/format";

export function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  );
}

/** Última línea de un desglose, en grande. */
export function Total({ label = "Total, IVA incluido", children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="type-h3 whitespace-nowrap">{children}</dd>
    </div>
  );
}

export function PriceLines({ pieceCents, shippingCents }: { pieceCents: number; shippingCents: number }) {
  return (
    <dl className="type-body flex flex-col gap-2">
      <Line label="Pieza">{formatCents(pieceCents)}</Line>
      <Line label="Envío">{formatCents(shippingCents)}</Line>
      <Total>{formatCents(pieceCents + shippingCents)}</Total>
    </dl>
  );
}
