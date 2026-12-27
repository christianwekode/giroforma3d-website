"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { TextArea, TextField } from "@/components/ui/field";
import { OptionCard } from "@/components/ui/option-card";
import { formatCents, parseCents } from "@/lib/format";
import { ApiError, type LiveOrder } from "@/lib/orders/browser";
import { MAX_TEXT, MIN_CHARGE_CENTS, isTrackingUrl } from "@/lib/orders/schema";
import { STATUS_NAMES, type OrderView, type Resolution } from "@/lib/orders/types";
import { AttachmentPicker, useAttachments } from "./attachments";

export type DialogName =
  | "cancel" | "claim" | "price" | "void-price" | "produce" | "ship" | "change-tracking" | "finish" | "resolve";

interface DialogProps {
  order: OrderView;
  live: LiveOrder;
  onClose: () => void;
}

/** Ventana de cada acción sobre un pedido. */
export function OrderDialog({ name, ...props }: DialogProps & { name: DialogName }) {
  const { order, live, onClose } = props;
  switch (name) {
    case "cancel":
      return order.role === "admin" ? <CancelAsAdmin {...props} /> : <CancelAsClient {...props} />;
    case "claim":
      return <Claim {...props} />;
    case "price":
      return <SetPrice {...props} />;
    case "void-price":
      return <VoidPrice {...props} />;
    case "ship":
    case "change-tracking":
      return <Ship {...props} change={name === "change-tracking"} />;
    case "resolve":
      return <Resolve {...props} />;
    case "produce":
      return (
        <Dialog
          title="¿Empezamos la fabricación?"
          text="El cliente recibirá un correo y verá el pedido en fabricación."
          confirm="Empezar fabricación"
          onConfirm={() => live.act({ action: "produce" })}
          onClose={onClose}
        />
      );
    case "finish":
      return (
        <Dialog
          title="¿Se ha entregado el pedido?"
          text="Márcalo cuando el transportista confirme la entrega. El cliente tendrá 14 días para reclamar."
          confirm="Marcar como finalizado"
          onConfirm={() => live.act({ action: "finish" })}
          onClose={onClose}
        />
      );
  }
}

/** Sin mensaje: el error está junto al campo que hay que corregir. */
const FIX_FIELDS = "";

function CancelAsClient({ live, onClose }: DialogProps) {
  const [text, setText] = useState("");
  return (
    <Dialog
      title="¿Quieres cancelar el pedido?"
      text="No se ha cobrado nada. Si lo cancelas, tendrás que enviar otra solicitud para imprimir la pieza."
      confirm="Cancelar pedido"
      onConfirm={() => live.act({ action: "cancel", text })}
      onClose={onClose}
    >
      <Text label="¿Por qué lo cancelas? (opcional)" placeholder="Nos ayuda a mejorar" value={text} onChange={setText} />
    </Dialog>
  );
}

function CancelAsAdmin({ order, live, onClose }: DialogProps) {
  const [text, setText] = useState("");
  const left = order.paidCents - order.refundedCents;
  const amount = formatCents(left);
  return (
    <Dialog
      title={left ? "¿Cancelar y devolver el dinero?" : `¿Cancelar el pedido ${order.number}?`}
      text={
        left
          ? `Se devolverán ${amount} a la tarjeta del cliente. No se puede deshacer.`
          : "El cliente recibirá un correo. No se ha cobrado nada y no se puede deshacer."
      }
      confirm={left ? `Cancelar y devolver ${amount}` : "Cancelar pedido"}
      onConfirm={() => live.act({ action: "cancel", text })}
      onClose={onClose}
    >
      <Text label="Motivo (opcional)" placeholder="El cliente lo verá en el historial" value={text} onChange={setText} />
    </Dialog>
  );
}

function Claim({ live, onClose }: DialogProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const attachments = useAttachments(live.request);
  const send = async () => {
    if (!text.trim()) {
      setError("Cuéntanos qué ha pasado");
      return FIX_FIELDS;
    }
    const files = await attachments.upload();
    return files instanceof ApiError ? files.message : live.act({ action: "claim", text, files });
  };
  return (
    <Dialog
      title="Hacer una reclamación"
      text="El pedido quedará en disputa hasta que lo resolvamos contigo."
      confirm="Enviar reclamación"
      onConfirm={send}
      onClose={onClose}
    >
      <Text
        label="Qué ha pasado"
        placeholder="Cuéntanos qué está mal en la pieza o en el envío"
        value={text}
        error={error}
        onChange={(value) => {
          setText(value);
          setError(undefined);
        }}
      />
      <AttachmentPicker attachments={attachments} optional />
    </Dialog>
  );
}

const VAT = 1.21;

function SetPrice({ order, live, onClose }: DialogProps) {
  const [piece, setPiece] = useState("");
  const [shipping, setShipping] = useState("");
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<{ piece?: string; shipping?: string }>({});
  const pieceCents = parseCents(piece);
  const shippingCents = parseCents(shipping);
  const total = (pieceCents ?? 0) + (shippingCents ?? 0);
  const net = Math.round(total / VAT);

  const send = async () => {
    const found = {
      piece: pieceCents
        ? total < MIN_CHARGE_CENTS && shippingCents !== undefined
          ? `Lo mínimo que se puede cobrar son ${formatCents(MIN_CHARGE_CENTS)}`
          : undefined
        : "Pon el precio de la pieza",
      shipping: shippingCents === undefined ? "Pon el precio del envío, o 0" : undefined,
    };
    setErrors(found);
    if (found.piece || found.shipping) return FIX_FIELDS;
    return live.act({ action: "price", pieceCents: pieceCents!, shippingCents: shippingCents!, text });
  };

  return (
    <Dialog
      title="Poner precio final"
      text={
        order.approxCents === null
          ? "La calculadora no pudo dar un precio aproximado."
          : `El cliente vio un precio aproximado de ${formatCents(order.approxCents)}.`
      }
      confirm="Enviar precio"
      onConfirm={send}
      onClose={onClose}
    >
      <div className="flex items-start gap-4">
        <MoneyField
          label="Pieza"
          value={piece}
          error={errors.piece}
          autoFocus
          onChange={(value) => {
            setPiece(value);
            setErrors({ ...errors, piece: undefined });
          }}
        />
        <MoneyField
          label="Envío"
          value={shipping}
          error={errors.shipping}
          onChange={(value) => {
            setShipping(value);
            setErrors({ ...errors, shipping: undefined });
          }}
        />
      </div>
      <div aria-live="polite" className="flex flex-col gap-1 rounded-24 bg-surface p-5">
        <p className="flex items-center justify-between gap-4">
          <span className="type-body text-muted">Total, IVA incluido</span>
          <span className="type-h3">{formatCents(total)}</span>
        </p>
        <p className="type-note text-muted">
          Son {formatCents(net)} más {formatCents(total - net)} de IVA.
        </p>
      </div>
      <Text label="Nota para el cliente (opcional)" placeholder="Qué incluye el precio" value={text} onChange={setText} />
    </Dialog>
  );
}

function VoidPrice({ order, live, onClose }: DialogProps) {
  const [text, setText] = useState("");
  return (
    <Dialog
      title={`¿Anular el precio de ${formatCents(order.price?.totalCents ?? 0)}?`}
      text="El cliente no podrá pagar hasta que pongas otro. El pedido vuelve a En revisión y el cambio queda en el historial."
      confirm="Anular precio"
      onConfirm={() => live.act({ action: "void-price", text })}
      onClose={onClose}
    >
      <Text label="Motivo (opcional)" placeholder="El cliente lo verá en el historial" value={text} onChange={setText} />
    </Dialog>
  );
}

function Ship({ order, live, onClose, change }: DialogProps & { change: boolean }) {
  const [url, setUrl] = useState(change ? (order.trackingUrl ?? "") : "");
  const [error, setError] = useState<string>();
  const send = async () => {
    if (!isTrackingUrl(url.trim())) {
      setError("Pega el enlace completo, empieza por https://");
      return FIX_FIELDS;
    }
    return live.act({ action: change ? "change-tracking" : "ship", url });
  };
  return (
    <Dialog
      title={change ? "Cambiar el seguimiento" : "Marcar como enviado"}
      text={change ? "El cliente recibirá un correo con el enlace nuevo." : "El cliente recibirá un correo con el enlace."}
      confirm={change ? "Guardar enlace" : "Marcar como enviado"}
      onConfirm={send}
      onClose={onClose}
    >
      <TextField
        soft
        autoFocus
        type="url"
        label="Enlace de seguimiento"
        placeholder="https://"
        value={url}
        error={error}
        onChange={(event) => {
          setUrl(event.target.value);
          setError(undefined);
        }}
      />
    </Dialog>
  );
}

function Resolve({ order, live, onClose }: DialogProps) {
  const [how, setHow] = useState<Resolution>("continue");
  const [amount, setAmount] = useState("");
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; text?: string }>({});
  const left = order.paidCents - order.refundedCents;
  const cents = parseCents(amount);

  const options: [Resolution, string, string][] = [
    ["continue", "Seguir donde estaba", `No hay cambios. El pedido vuelve a ${STATUS_NAMES[previousStatus(order)]}.`],
    ["repeat", "Repetir la pieza", "Vuelve a En fabricación, sin coste para el cliente."],
    ["refund", "Devolver dinero", "Todo o una parte, a la tarjeta con la que pagó."],
  ];
  const confirm = {
    continue: "Resolver",
    repeat: "Resolver y repetir",
    refund: cents ? `Resolver y devolver ${formatCents(cents)}` : "Resolver y devolver",
  };

  const send = async () => {
    const found = {
      amount:
        how !== "refund" ? undefined
        : !cents ? "Pon el importe"
        : cents > left ? `Como mucho puedes devolver ${formatCents(left)}`
        : undefined,
      text: text.trim() ? undefined : "Escribe una explicación para el cliente",
    };
    setErrors(found);
    if (found.amount || found.text) return FIX_FIELDS;
    return live.act({ action: "resolve", how, text, cents: how === "refund" ? cents : undefined });
  };

  return (
    <Dialog
      title="Resolver la reclamación"
      text="El cliente recibirá un correo con tu explicación."
      confirm={confirm[how]}
      onConfirm={send}
      onClose={onClose}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Cómo se resuelve</legend>
        {options.map(([id, name, hint]) => (
          <OptionCard key={id} name="resolucion" checked={how === id} onSelect={() => setHow(id)}>
            <span className="type-label">{name}</span>
            <span className="type-note text-muted">{hint}</span>
          </OptionCard>
        ))}
      </fieldset>
      {how === "refund" && (
        <div className="flex flex-col gap-2">
          <MoneyField
            label="Importe que devuelves"
            value={amount}
            error={errors.amount}
            onChange={(value) => {
              setAmount(value);
              setErrors({ ...errors, amount: undefined });
            }}
          />
          <p className="type-note text-muted">
            {order.refundedCents ? `Le quedan ${formatCents(left)} por devolver` : `Pagó ${formatCents(left)}`}. Si
            devuelves todo, el pedido queda cancelado.
          </p>
        </div>
      )}
      <Text
        label="Explicación para el cliente"
        placeholder="Qué habéis acordado"
        value={text}
        error={errors.text}
        onChange={(value) => {
          setText(value);
          setErrors({ ...errors, text: undefined });
        }}
      />
    </Dialog>
  );
}

/** Estado en el que estaba el pedido cuando se abrió la reclamación. */
function previousStatus({ events }: OrderView) {
  const reached = events.findLast(({ type }) => ["finished", "shipping", "production", "payment"].includes(type));
  return ({ finished: "finished", shipping: "shipped", production: "production" } as const)[reached?.type as "finished"] ?? "paid";
}

interface TextProps {
  label: string;
  placeholder: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

function Text({ onChange, ...props }: TextProps) {
  return <TextArea soft maxLength={MAX_TEXT} onChange={(event) => onChange(event.target.value)} {...props} />;
}

interface MoneyFieldProps extends Omit<TextProps, "placeholder"> {
  autoFocus?: boolean;
}

/** Importe en euros. Al salir del campo se escribe completo, con sus dos decimales. */
function MoneyField({ value, onChange, ...props }: MoneyFieldProps) {
  return (
    <TextField
      soft
      inputMode="decimal"
      placeholder="0,00 €"
      maxLength={14}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => {
        const cents = parseCents(value);
        if (cents !== undefined) onChange(formatCents(cents));
      }}
      {...props}
    />
  );
}
