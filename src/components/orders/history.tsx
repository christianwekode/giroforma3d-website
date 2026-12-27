import type { ComponentType, ReactNode, SVGProps } from "react";
import { ButtonLink, TextButton, textLink } from "@/components/ui/button";
import {
  BanIcon, CardIcon, ClockIcon, ExternalIcon, FileIcon, PackageIcon, PrinterIcon, ResolvedIcon, TagIcon, TruckIcon,
  UndoIcon, WarningIcon,
} from "@/components/ui/icons";
import { formatBytes } from "@/lib/files";
import { formatCents, formatMoment } from "@/lib/format";
import { eventText, type PaymentStep } from "@/lib/orders/texts";
import type { EventType, EventView, FileView, OrderView } from "@/lib/orders/types";
import type { DialogName } from "./dialogs";
import { Line, Total } from "./prices";

interface HistoryProps {
  order: OrderView;
  step: PaymentStep;
  onOpen: (dialog: DialogName) => void;
}

export function History({ order, step, onOpen }: HistoryProps) {
  return (
    <ol className="flex flex-col">
      {order.events.map((event) => (
        <Entry key={event.id} event={event} order={order}>
          {event.type === "price" && <Price event={event} order={order} step={step} onOpen={onOpen} />}
          {(event.type === "message" || event.type === "claim") && <Bubble event={event} />}
          {event.data.url && <Tracking url={event.data.url} current={event.data.url === order.trackingUrl} />}
        </Entry>
      ))}
    </ol>
  );
}

function Entry({ event, order, children }: { event: EventView; order: OrderView; children: ReactNode }) {
  const { title, text } = eventText(event, order);
  return (
    <li className="flex gap-4">
      <div aria-hidden className="flex flex-col items-center gap-1">
        <Mark event={event} order={order} />
        <span className="mb-1 w-0.5 flex-1 bg-line" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-2 pb-8">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="type-label break-words">{title}</h3>
            <time dateTime={event.at} className="type-note shrink-0 text-muted">
              {formatMoment(event.at)}
            </time>
          </div>
          {text && <p className="type-body break-words whitespace-pre-line text-muted">{text}</p>}
        </div>
        {children}
      </div>
    </li>
  );
}

const OUTLINED = "bg-white text-muted border border-line";
const GREEN = "bg-success-soft text-success-text";
const RED = "bg-error-soft text-error-text";
const VIOLET = "bg-violet-soft text-violet-text";

const MARKS: Record<Exclude<EventType, "message">, [icon: ComponentType<SVGProps<SVGSVGElement>>, color: string]> = {
  request: [ClockIcon, "bg-hover"],
  price: [TagIcon, "bg-accent-soft text-accent-text"],
  "price-void": [TagIcon, OUTLINED],
  payment: [CardIcon, GREEN],
  "payment-returned": [UndoIcon, OUTLINED],
  production: [PrinterIcon, "bg-blue-soft text-blue-text"],
  shipping: [TruckIcon, VIOLET],
  tracking: [TruckIcon, VIOLET],
  finished: [PackageIcon, "bg-success-text text-white"],
  claim: [WarningIcon, RED],
  dispute: [WarningIcon, RED],
  resolution: [ResolvedIcon, GREEN],
  refund: [UndoIcon, GREEN],
  cancelled: [BanIcon, OUTLINED],
};

function Mark({ event, order }: { event: EventView; order: OrderView }) {
  const shape = "flex size-10 shrink-0 items-center justify-center rounded-full";
  if (event.type === "message") {
    const admin = event.author === "admin";
    return (
      <span className={`type-label-small ${shape} ${admin ? "bg-inverse text-white" : "bg-accent-soft text-accent-text"}`}>
        {admin ? "G" : initials(order.name)}
      </span>
    );
  }
  const [Icon, color] = MARKS[event.type];
  const voided = event.type === "price" && event.id !== order.price?.event;
  return (
    <span className={`${shape} ${voided ? OUTLINED : color}`}>
      <Icon width={20} height={20} />
    </span>
  );
}

function initials(name: string): string {
  const [first = "", second = ""] = name.trim().split(/\s+/);
  return ([...first].slice(0, 1).join("") + [...second].slice(0, 1).join("")).toUpperCase();
}

function Bubble({ event }: { event: EventView }) {
  const images = event.files.filter((file) => file.image);
  const others = event.files.filter((file) => !file.image);
  return (
    <div className={`flex flex-col gap-4 rounded-24 p-5 ${event.type === "claim" ? "bg-error-soft" : "bg-surface"}`}>
      {event.text && <p className="type-body break-words whitespace-pre-line">{event.text}</p>}
      {images.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((file) => (
            <li key={file.id}>
              <a href={fileUrl(file)} target="_blank" rel="noreferrer" className="block rounded-16">
                {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado, no pasa por el optimizador */}
                <img src={fileUrl(file)} alt={file.name} loading="lazy" className="size-24 rounded-16 bg-surface-strong object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className="flex flex-col gap-2">
          {others.map((file) => (
            <li key={file.id}>
              <a
                href={fileUrl(file)}
                download={file.name}
                className="flex w-full max-w-80 items-center gap-3 rounded-16 border border-line bg-page px-4 py-3 hover:bg-surface-strong"
              >
                <FileIcon className="shrink-0" />
                <span className="flex min-w-0 flex-col">
                  <span className="type-label-small truncate">{file.name}</span>
                  <span className="type-note text-muted">{formatBytes(file.size)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const fileUrl = (file: FileView) => `/api/archivos/${file.id}`;

function Price({ event, order, step, onOpen }: HistoryProps & { event: EventView }) {
  const pieceCents = event.data.pieceCents!;
  const shippingCents = event.data.shippingCents!;
  const current = event.id === order.price?.event;
  const payable = current && order.status === "payment";
  const struck = current ? "" : "text-muted line-through";
  return (
    <div className="flex w-full max-w-[480px] flex-col gap-4 rounded-24 border border-line p-6">
      {!current && <Tag className="bg-surface-strong text-muted">Anulado</Tag>}
      {current && order.paidCents > 0 && <Tag className={GREEN}>Pagado</Tag>}
      {event.text && <p className="type-body break-words whitespace-pre-line text-muted">{event.text}</p>}
      <dl className="type-body flex flex-col gap-2">
        <Line label="Pieza">
          <span className={struck}>{formatCents(pieceCents)}</span>
        </Line>
        <Line label="Envío">
          <span className={struck}>{formatCents(shippingCents)}</span>
        </Line>
        <div className="mt-2 border-t border-line pt-4">
          <Total>
            <span className={struck}>{formatCents(pieceCents + shippingCents)}</span>
          </Total>
        </div>
      </dl>
      {payable && order.role === "admin" && (
        <TextButton onClick={() => onOpen("void-price")} className="self-start">
          Anular este precio
        </TextButton>
      )}
      {payable && order.role === "client" && step !== "confirming" && (
        <div className="flex flex-col gap-3">
          <ButtonLink href={`/pedidos/${order.token}/pago`} size="sm" className="w-full">
            Pagar {formatCents(pieceCents + shippingCents)}
          </ButtonLink>
          <p className="type-note text-muted">Antes te pediremos los datos de envío y de factura.</p>
        </div>
      )}
    </div>
  );
}

function Tag({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`type-label-small self-start rounded-full px-3 py-1 ${className}`}>{children}</span>;
}

function Tracking({ url, current }: { url: string; current: boolean }) {
  const address = url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  if (!current)
    return <p className="type-note max-w-[420px] truncate rounded-16 border border-line px-4 py-3 text-muted line-through">{address}</p>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex w-full max-w-[420px] items-center gap-3 rounded-16 border border-line px-4 py-3 transition-colors hover:bg-surface"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={textLink}>Seguir el envío</span>
        <span className="type-note truncate text-muted">{address}</span>
      </span>
      <ExternalIcon width={20} height={20} className="shrink-0 text-icon" />
    </a>
  );
}
