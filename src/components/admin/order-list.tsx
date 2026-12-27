"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LoadError } from "@/components/orders/order-screen";
import { StatusBadge } from "@/components/orders/status-badge";
import { TextButton } from "@/components/ui/button";
import { ChevronRightIcon, SearchIcon } from "@/components/ui/icons";
import { formatAgo, formatCents } from "@/lib/format";
import { colorOf, describeQuantity } from "@/lib/options";
import { ApiError, callApi } from "@/lib/orders/browser";
import { STATUS_IDS, STATUS_NAMES, type OrderRow, type Status } from "@/lib/orders/types";
import { closeSession, useAdminSession } from "./admin-gate";

const REFRESH_MS = 30_000;

export function OrderList() {
  const { orders, failure, reload } = useOrders();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>();

  const found = orders?.filter((order) => matches(order, search));
  const shown = found?.filter((order) => !status || order.status === status);

  return (
    <div className="flex flex-col gap-6 tablet:gap-8 desktop:gap-10">
      <div className="flex flex-col gap-6 desktop:flex-row desktop:items-center desktop:justify-between">
        <h1 className="type-h1">Pedidos</h1>
        {Boolean(orders?.length) && (
          <label className="flex h-14 w-full items-center gap-3 rounded-full border border-field px-5 focus-within:border-inverse-strong desktop:w-[400px]">
            <SearchIcon width={20} height={20} className="shrink-0 text-icon" />
            <span className="sr-only">Buscar pedidos</span>
            <input
              type="search"
              value={search}
              placeholder="Número, cliente o archivo"
              onChange={(event) => setSearch(event.target.value)}
              className="type-note w-full min-w-0 bg-transparent outline-none placeholder:text-muted max-tablet:text-base [&::-webkit-search-cancel-button]:brightness-0"
            />
          </label>
        )}
      </div>

      {!orders && (failure ? <LoadError text={failure} onRetry={reload} /> : <p role="status" className="type-body text-muted">Cargando los pedidos…</p>)}

      {orders?.length === 0 && (
        <Empty title="Todavía no hay pedidos" text="Cuando alguien envíe una solicitud, aparecerá aquí y te llegará un correo." />
      )}

      {found && orders!.length > 0 && (
        <>
          <Filters orders={found} selected={status} onSelect={setStatus} />
          {shown!.length > 0 ? (
            <Rows orders={shown!} />
          ) : search.trim() ? (
            <Empty title={`No hay ningún pedido con «${search.trim()}»`} text="Prueba con el número, el nombre del cliente o el archivo.">
              <TextButton onClick={() => setSearch("")}>Quitar la búsqueda</TextButton>
            </Empty>
          ) : (
            <Empty title={`No hay ningún pedido en ${STATUS_NAMES[status!]}`}>
              <TextButton onClick={() => setStatus(undefined)}>Ver todos</TextButton>
            </Empty>
          )}
        </>
      )}
    </div>
  );
}

function useOrders() {
  const key = useAdminSession();
  const [orders, setOrders] = useState<OrderRow[]>();
  const [failure, setFailure] = useState<string>();

  const reload = useCallback(async () => {
    try {
      const answer = await callApi<{ orders: OrderRow[] }>("/api/admin/pedidos", { key });
      setOrders(answer.orders);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.status === 401) closeSession();
      setFailure(error.message);
    }
  }, [key]);

  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && reload();
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);

  return { orders, failure, reload };
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function matches({ number, name, email, file }: OrderRow, search: string): boolean {
  const words = plain(search).split(/\s+/).filter(Boolean);
  const text = plain(`${number} ${name} ${email} ${file}`);
  return words.every((word) => text.includes(word));
}

function Filters({ orders, selected, onSelect }: { orders: OrderRow[]; selected?: Status; onSelect: (status?: Status) => void }) {
  const filters = [
    { id: undefined, name: "Todos", count: orders.length },
    ...STATUS_IDS.map((id) => ({ id, name: STATUS_NAMES[id], count: orders.filter(({ status }) => status === id).length })),
  ];
  return (
    <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
      {filters.map(({ id, name, count }) => (
        <button
          key={name}
          type="button"
          aria-pressed={selected === id}
          onClick={() => onSelect(id)}
          className="type-label rounded-full px-6 py-3 outline-1 -outline-offset-1 outline-line transition-colors hover:bg-surface-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-inverse aria-pressed:text-white aria-pressed:outline-inverse"
        >
          {name} {count}
        </button>
      ))}
    </div>
  );
}

const COLUMNS =
  "desktop:grid desktop:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_168px_100px_160px_20px] desktop:items-center desktop:gap-6";

function Rows({ orders }: { orders: OrderRow[] }) {
  return (
    <div>
      <div aria-hidden className={`type-note hidden border-b border-line pb-3 text-muted ${COLUMNS}`}>
        <span>Pedido</span>
        <span>Cliente</span>
        <span>Pieza</span>
        <span>Estado</span>
        <span className="text-right">Importe</span>
        <span>Actividad</span>
      </div>
      <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-1 desktop:gap-0">
        {orders.map((order) => (
          <li key={order.token} className="min-w-0">
            <Row order={order} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({ order }: { order: OrderRow }) {
  const { options, pieces } = order;
  const piece = `${describeQuantity(options.quantity, pieces)}, ${options.material} ${colorOf(options.color).name.toLowerCase()}`;
  // En tableta y móvil cada pedido es una tarjeta: el orden de las piezas cambia, pero son las mismas.
  return (
    <Link
      href={`/admin/pedidos/${order.token}`}
      className={`grid h-full grid-cols-[minmax(0,1fr)_auto] content-between gap-x-4 gap-y-4 rounded-24 border border-line p-5 transition-colors hover:bg-surface desktop:rounded-none desktop:border-0 desktop:border-b desktop:px-0 ${COLUMNS}`}
    >
      <span className="type-label self-center">{order.number}</span>
      <span className="col-span-2 flex min-w-0 flex-col gap-1 max-desktop:row-start-2 desktop:col-span-1">
        <span className="type-body truncate">{order.name}</span>
        <span className="type-note hidden truncate text-muted desktop:block">{order.email}</span>
        <span className="type-body truncate text-muted desktop:hidden">{order.file}</span>
        <span className="type-body truncate text-muted desktop:hidden">{piece}</span>
      </span>
      <span className="hidden min-w-0 flex-col gap-1 desktop:flex">
        <span className="type-body truncate">{order.file}</span>
        <span className="type-note truncate text-muted">{piece}</span>
      </span>
      <span className="flex max-desktop:col-start-2 max-desktop:row-start-1">
        <StatusBadge status={order.status} />
      </span>
      <span className="type-body self-center text-right whitespace-nowrap max-desktop:col-start-2 max-desktop:row-start-3">
        {order.cents === null ? "A consultar" : formatCents(order.cents)}
      </span>
      <span className="type-note flex flex-col justify-center gap-1 text-muted max-desktop:col-start-1 max-desktop:row-start-3">
        {formatAgo(order.updatedAt)}
        {order.unread && (
          <span className="type-label-small flex items-center gap-2 text-accent-text">
            <span aria-hidden className="size-2 rounded-full bg-accent" />
            Mensaje nuevo
          </span>
        )}
      </span>
      <ChevronRightIcon width={20} height={20} className="hidden text-icon desktop:block" />
    </Link>
  );
}

function Empty({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-40 bg-surface px-6 py-16 text-center">
      <div className="flex flex-col gap-2">
        <h2 className="type-h3 break-words">{title}</h2>
        {text && <p className="type-body text-muted">{text}</p>}
      </div>
      {children}
    </div>
  );
}
