"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { showToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import type { Size } from "@/lib/mesh/measure";
import { orderKey, saveKey, useKey, useOrder, type LiveOrder } from "@/lib/orders/browser";
import type { PaymentStep } from "@/lib/orders/texts";
import { AccessForm } from "./access-form";
import { OrderScreen } from "./order-screen";

/** Pide el correo la primera vez y, cuando este navegador ya tiene la clave, enseña la página del pedido. */
export function ClientGate({ token, children }: { token: string; children: (live: LiveOrder) => ReactNode }) {
  const key = useKey(orderKey(token));
  if (key === undefined) return null;
  if (key === null) return <AccessForm token={token} />;
  return (
    <Live token={token} accessKey={key}>
      {children}
    </Live>
  );
}

function Live({ token, accessKey, children }: { token: string; accessKey: string; children: (live: LiveOrder) => ReactNode }) {
  const live = useOrder(
    token,
    accessKey,
    (text) => showToast("Tu pedido ha cambiado", text),
    () => saveKey(orderKey(token), null),
  );
  return children(live);
}

interface ClientOrderProps {
  token: string;
  buildVolume: Size;
  /** Cómo se vuelve de la página de pago: `hecho` o `sin-terminar`. */
  payment?: string;
}

export function ClientOrder({ token, buildVolume, payment }: ClientOrderProps) {
  return <ClientGate token={token}>{(live) => <ClientOrderPage live={live} buildVolume={buildVolume} payment={payment} />}</ClientGate>;
}

const CHECK_MS = 3_000;
/** Pasado este tiempo se deja de esperar. Si el pago llega más tarde, se apunta igual. */
const MAX_CHECKS = 40;

function ClientOrderPage({ live, buildVolume, payment }: { live: LiveOrder } & Pick<ClientOrderProps, "buildVolume" | "payment">) {
  const step = usePaymentStep(live, payment);
  return (
    <OrderScreen
      live={live}
      buildVolume={buildVolume}
      step={step}
      heading={(order) => (
        <div className="flex flex-col gap-2">
          <h1 className="type-h1">Pedido {order.number}</h1>
          <p className="type-body text-muted">Solicitado el {formatDate(order.createdAt)}</p>
        </div>
      )}
    />
  );
}

/** Al volver de Stripe, pregunta por el pago hasta que se confirma. */
function usePaymentStep({ order, request }: LiveOrder, payment?: string): PaymentStep {
  const [checks, setChecks] = useState(0);
  const waiting = order?.checkoutOpen ?? false;
  const returned = payment === "hecho";
  // Quien paga y cierra la pestaña sin volver a la web queda apuntado la próxima vez que entra.
  const pending = waiting && checks < (returned ? MAX_CHECKS : 1);

  const check = useCallback(async () => {
    await request("/pago", { method: "PUT" });
    setChecks((count) => count + 1);
  }, [request]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(check, checks ? CHECK_MS : 0);
    return () => clearTimeout(timer);
  }, [check, checks, pending]);

  if (!waiting) return undefined;
  if (returned) return pending ? "confirming" : undefined;
  return payment === "sin-terminar" ? "failed" : undefined;
}
