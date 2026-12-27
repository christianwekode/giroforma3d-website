"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { CardIcon } from "@/components/ui/icons";
import { formatCents } from "@/lib/format";
import { ApiError, type LiveOrder } from "@/lib/orders/browser";
import { AccessCard } from "./access-card";
import { ClientGate } from "./client-order";

/** Sustituye a la página de Stripe mientras no hay clave, para poder probar el recorrido entero. */
export function TestPayment({ token }: { token: string }) {
  return <ClientGate token={token}>{(live) => <TestPaymentCard token={token} live={live} />}</ClientGate>;
}

function TestPaymentCard({ token, live: { order, request } }: { token: string; live: LiveOrder }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const pay = async () => {
    setPending(true);
    const answer = await request("/pago/prueba", { method: "POST" });
    if (!(answer instanceof ApiError)) return router.push(`/pedidos/${token}?pago=hecho`);
    setFailure(answer.message);
    setPending(false);
  };

  return (
    <AccessCard
      icon={<CardIcon />}
      title="Pago de prueba"
      text="Aquí se abrirá la página de Stripe cuando esté configurada. De momento no se cobra nada."
    >
      <FormError>{failure}</FormError>
      <Button size="sm" disabled={pending || !order?.price} onClick={pay}>
        {order?.price ? `Dar por pagados ${formatCents(order.price.totalCents)}` : "Dar por pagado"}
      </Button>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => router.push(`/pedidos/${token}?pago=sin-terminar`)}>
        Volver sin pagar
      </Button>
    </AccessCard>
  );
}
