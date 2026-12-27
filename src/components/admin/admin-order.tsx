"use client";

import { useEffect } from "react";
import { BackLink } from "@/components/orders/back-link";
import { OrderScreen } from "@/components/orders/order-screen";
import { showToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import type { Size } from "@/lib/mesh/measure";
import { useOrder } from "@/lib/orders/browser";
import { closeSession, useAdminSession } from "./admin-gate";

export function AdminOrder({ token, buildVolume }: { token: string; buildVolume: Size }) {
  const live = useOrder(token, useAdminSession(), (text) => showToast("Pedido actualizado", text), closeSession);
  const { order, act } = live;
  const unread = order?.unread;

  useEffect(() => {
    if (unread) act({ action: "seen" });
  }, [act, unread]);

  return (
    <OrderScreen
      live={live}
      buildVolume={buildVolume}
      heading={({ number, name, createdAt }) => (
        <div className="flex flex-col gap-2">
          <BackLink href="/admin">Todos los pedidos</BackLink>
          <h1 className="type-h1">Pedido {number}</h1>
          <p className="type-body text-muted">
            {name}, {formatDate(createdAt)}
          </p>
        </div>
      )}
    />
  );
}
