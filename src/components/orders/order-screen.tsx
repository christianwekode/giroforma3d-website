"use client";

import { useState, type ReactNode } from "react";
import { TextButton } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import type { Size } from "@/lib/mesh/measure";
import type { LiveOrder } from "@/lib/orders/browser";
import type { PaymentStep } from "@/lib/orders/texts";
import type { OrderView } from "@/lib/orders/types";
import { Composer } from "./composer";
import { OrderDialog, type DialogName } from "./dialogs";
import { History } from "./history";
import { ModelPanel } from "./model-panel";
import { Summary } from "./summary";

interface OrderScreenProps {
  live: LiveOrder;
  buildVolume: Size;
  step?: PaymentStep;
  /** Título de la página, con el pedido ya cargado. */
  heading: (order: OrderView) => ReactNode;
}

/** Detalle de un pedido. Lo comparten el cliente y el administrador. */
export function OrderScreen({ live, buildVolume, step, heading }: OrderScreenProps) {
  const [dialog, setDialog] = useState<DialogName>();
  const { order, failure, reload } = live;

  if (!order) return failure ? <LoadError text={failure} onRetry={reload} /> : <OrderSkeleton />;

  return (
    <div className="flex flex-col gap-6 tablet:gap-8 desktop:gap-10">
      {heading(order)}
      <div className="grid items-start gap-8 desktop:grid-cols-[400px_minmax(0,1fr)]">
        <Summary order={order} step={step} onOpen={setDialog} />
        <div className="flex min-w-0 flex-col gap-8 desktop:gap-10">
          <ModelPanel order={order} buildVolume={buildVolume} />
          <section aria-labelledby="historial" className="flex flex-col gap-6">
            <h2 id="historial" className="type-h3">
              Historial
            </h2>
            <div className="flex flex-col gap-6">
              <History order={order} step={step} onOpen={setDialog} />
              <Composer order={order} live={live} />
            </div>
          </section>
        </div>
      </div>
      {dialog && <OrderDialog name={dialog} order={order} live={live} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex max-w-[560px] flex-col items-start gap-4">
      <FormError>{text}</FormError>
      <TextButton onClick={onRetry}>Volver a intentarlo</TextButton>
    </div>
  );
}

/** Hueco de la página mientras llega el pedido. */
function OrderSkeleton() {
  const block = "animate-pulse bg-surface-strong";
  return (
    <div role="status" className="flex flex-col gap-6 tablet:gap-8 desktop:gap-10">
      <span className="sr-only">Cargando el pedido</span>
      <div className={`h-20 w-60 rounded-24 ${block}`} />
      <div className="grid gap-8 desktop:grid-cols-[400px_minmax(0,1fr)]">
        <div className={`h-[640px] rounded-40 ${block}`} />
        <div className={`h-[440px] rounded-56 tablet:h-[540px] desktop:h-[640px] ${block}`} />
      </div>
    </div>
  );
}
