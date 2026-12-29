import type { ReactNode } from "react";
import { Button, ButtonLink, TextButton } from "@/components/ui/button";
import { formatCents, formatDuration, formatGrams, formatSize } from "@/lib/format";
import { FINISHES, colorOf, describeQuantity } from "@/lib/options";
import type { Address } from "@/lib/orders/schema";
import { statusText, type PaymentStep } from "@/lib/orders/texts";
import type { OrderView } from "@/lib/orders/types";
import { printSeconds } from "@/lib/pricing/quote";
import { QUOTE_PATH } from "@/lib/site";
import type { DialogName } from "./dialogs";
import { Line, PriceLines, Total } from "./prices";
import { StatusBadge } from "./status-badge";

interface SummaryProps {
  order: OrderView;
  step: PaymentStep;
  onOpen: (dialog: DialogName) => void;
}

/** Tarjeta con el estado del pedido, lo que se puede hacer ahora y todos sus datos. */
export function Summary({ order, step, onOpen }: SummaryProps) {
  const { title, text } = statusText(order, step);
  const { delivery, billing, role } = order;
  const actions = role === "admin" ? adminActions(order, onOpen) : clientActions(order, step, onOpen);
  return (
    <section
      aria-label="Resumen del pedido"
      className="flex flex-col gap-6 rounded-40 bg-surface-strong p-8 [&>*+*]:border-t [&>*+*]:border-line [&>*+*]:pt-6"
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4" aria-live="polite">
          <StatusBadge status={order.status} />
          <div className="flex flex-col gap-2">
            <h2 className="type-h5">{title}</h2>
            {text && <p className="type-body text-muted">{text}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-col items-center gap-4 [&>.group\/button]:w-full">{actions}</div>}
      </div>

      <Piece order={order} />
      <Amounts order={order} />

      {(role === "admin" || delivery) && (
        <div className="flex flex-col gap-4">
          {role === "admin" && (
            <Data title="Cliente">
              <p>{order.name}</p>
              <p>
                <a href={`mailto:${order.email}`} className="hover:underline">
                  {order.email}
                </a>
              </p>
              {order.phone && (
                <p>
                  <a href={`tel:${order.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">
                    {order.phone}
                  </a>
                </p>
              )}
            </Data>
          )}
          {delivery && (
            <Data title="Envío">
              <p>
                {delivery.name}, {delivery.phone}
              </p>
              <AddressLines address={delivery} />
            </Data>
          )}
          {delivery && billing && (
            <Data title="Factura">
              <p>{billing.kind === "company" ? billing.name : delivery.name}</p>
              {billing.nif && <p>NIF {billing.nif}</p>}
              <AddressLines address={billing.address ?? delivery} />
            </Data>
          )}
        </div>
      )}
    </section>
  );
}

function clientActions({ status, token, price, trackingUrl, resolution, can }: OrderView, step: PaymentStep, onOpen: SummaryProps["onOpen"]) {
  const cancel = (label: string) => (
    <TextButton danger onClick={() => onOpen("cancel")}>
      {label}
    </TextButton>
  );
  const claim = can.claim && (
    <Button variant="outline" size="sm" onClick={() => onOpen("claim")}>
      Hacer una reclamación
    </Button>
  );
  const claimLink = can.claim && <TextButton onClick={() => onOpen("claim")}>Hacer una reclamación</TextButton>;
  switch (status) {
    case "review":
      return cancel("Cancelar solicitud");
    case "payment":
      if (step === "confirming")
        return (
          <Button size="sm" disabled>
            Confirmando el pago…
          </Button>
        );
      return (
        <>
          <ButtonLink href={`/pedidos/${token}/pago`} size="sm">
            {step === "failed" ? "Volver a pagar" : `Pagar ${formatCents(price!.totalCents)}`}
          </ButtonLink>
          {cancel("Cancelar pedido")}
        </>
      );
    case "shipped":
      return (
        <>
          <ButtonLink href={trackingUrl!} target="_blank" rel="noreferrer" size="sm">
            Seguir el envío
          </ButtonLink>
          {claimLink}
        </>
      );
    case "finished":
      return (resolution === "refund" ? claimLink : claim) || null;
    case "cancelled":
      return (
        <ButtonLink href={QUOTE_PATH} size="sm">
          Calcular otro presupuesto
        </ButtonLink>
      );
    default:
      return claim || null;
  }
}

function adminActions({ status }: OrderView, onOpen: SummaryProps["onOpen"]) {
  const main = (dialog: DialogName, label: string, variant?: "outline") => (
    <Button size="sm" variant={variant} onClick={() => onOpen(dialog)}>
      {label}
    </Button>
  );
  const cancel = (label: string) => (
    <TextButton danger onClick={() => onOpen("cancel")}>
      {label}
    </TextButton>
  );
  switch (status) {
    case "review":
      return (
        <>
          {main("price", "Poner precio final")}
          {cancel("Cancelar pedido")}
        </>
      );
    case "payment":
      return (
        <>
          {main("void-price", "Anular precio", "outline")}
          {cancel("Cancelar pedido")}
        </>
      );
    case "paid":
      return (
        <>
          {main("produce", "Empezar fabricación")}
          {cancel("Cancelar y devolver el dinero")}
        </>
      );
    case "production":
      return (
        <>
          {main("ship", "Marcar como enviado")}
          {cancel("Cancelar y devolver el dinero")}
        </>
      );
    case "shipped":
      return (
        <>
          {main("finish", "Marcar como finalizado")}
          <TextButton onClick={() => onOpen("change-tracking")}>Cambiar el seguimiento</TextButton>
        </>
      );
    case "dispute":
      return main("resolve", "Resolver reclamación");
    default:
      return null;
  }
}

function Piece({ order }: { order: OrderView }) {
  const { options, model, estimate, file } = order;
  const color = colorOf(options.color);
  const finish = FINISHES[options.finish];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="type-h5 break-words">{file.name}</h2>
        <p className="type-body text-muted">{describeQuantity(options.quantity, model.pieces)}</p>
      </div>
      <dl className="type-body flex flex-col gap-2">
        <Line label="Material">{options.material}</Line>
        <Line label="Color">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="size-4 rounded-full border border-line" style={{ background: color.hex }} />
            {color.name}
          </span>
        </Line>
        <Line label="Acabado">
          {finish.name}, {finish.print.layerHeight.toLocaleString("es-ES", { minimumFractionDigits: 2 })} mm
        </Line>
        <Line label="Relleno">{options.infill} %</Line>
        <Line label={model.pieces > 1 ? "Pieza más grande" : "Medidas"}>{formatSize(model.size)}</Line>
        {estimate && (
          <>
            <Line label="Peso">{formatGrams(estimate.grams * options.quantity)}</Line>
            <Line label="Impresión">{formatDuration(printSeconds(estimate, options.quantity))}</Line>
          </>
        )}
      </dl>
    </div>
  );
}

function Amounts({ order }: { order: OrderView }) {
  const { price, approxCents, paidCents, refundedCents, status } = order;
  if (refundedCents)
    return (
      <dl className="type-body flex flex-col gap-2">
        <Line label="Pagado">{formatCents(paidCents)}</Line>
        <Line label="Devuelto">−{formatCents(refundedCents)}</Line>
        <Total label="Total">{formatCents(paidCents - refundedCents)}</Total>
      </dl>
    );
  if (price) return <PriceLines {...price} />;
  return (
    <div className="flex flex-col gap-2">
      <dl className="type-body">
        <Total label="Precio aproximado">{approxCents === null ? "A consultar" : formatCents(approxCents)}</Total>
      </dl>
      {status === "review" && (
        <p className="type-note text-muted">El precio final puede cambiar al revisar el archivo.</p>
      )}
    </div>
  );
}

function Data({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="type-label">{title}</h3>
      <div className="type-body flex flex-col gap-1 break-words text-muted">{children}</div>
    </div>
  );
}

function AddressLines({ address: { street, extra, postalCode, city, province } }: { address: Address }) {
  return (
    <>
      <p>{[street, extra].filter(Boolean).join(", ")}</p>
      <p>
        {postalCode} {city}
        {province !== city && `, ${province}`}
      </p>
    </>
  );
}
