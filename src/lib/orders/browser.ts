"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ChangeAnswer } from "./respond";
import type { Action } from "./schema";
import type { OrderView } from "./types";

/** Lo que usan las páginas de pedidos para hablar con el servidor. */

/** Nombres en localStorage. Es provisional: lo sustituirá la sesión de Supabase. */
export const ADMIN_KEY = "giroforma3d:admin";
export const orderKey = (token: string) => `giroforma3d:pedido:${token}`;

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Clave guardada en este navegador. `undefined` mientras carga la página y `null` si no hay. */
export const useKey = (name: string): string | null | undefined =>
  useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(name),
    () => undefined,
  );

export function saveKey(name: string, key: string | null) {
  if (key === null) localStorage.removeItem(name);
  else localStorage.setItem(name, key);
  listeners.forEach((listener) => listener());
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

interface CallOptions {
  method?: string;
  key?: string;
  json?: unknown;
  body?: Blob;
}

export async function callApi<T>(path: string, { method = "GET", key, json, body }: CallOptions = {}): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: {
      ...(key && { Authorization: `Bearer ${key}` }),
      ...(json !== undefined && { "Content-Type": "application/json" }),
    },
    body: json === undefined ? body : JSON.stringify(json),
  }).catch(() => {
    throw new ApiError("No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.");
  });
  const answer = await response.json().catch(() => null);
  if (response.ok) return answer as T;
  throw new ApiError(answer?.error ?? "Algo ha fallado. Vuelve a intentarlo en unos minutos.", response.status);
}

const REFRESH_MS = 30_000;

export interface LiveOrder {
  order?: OrderView;
  failure?: string;
  /** Pide algo al servidor sobre este pedido. Devuelve la respuesta, o el error si no ha ido bien. */
  request: <T extends object>(path: string, options: CallOptions) => Promise<T | ApiError>;
  /** Hace un cambio en el pedido y lo deja al día en la página. Devuelve el error, si lo hay. */
  act: (action: Action) => Promise<string | undefined>;
  reload: () => Promise<void>;
}

/** Mantiene un pedido al día: al volver a la pestaña, cada cierto tiempo y después de cada cambio. */
export function useOrder(token: string, key: string, onNotice: (text: string) => void, onClosed: () => void): LiveOrder {
  const [order, setOrder] = useState<OrderView>();
  const [failure, setFailure] = useState<string>();
  const changes = useRef(0);
  const callbacks = useRef({ onNotice, onClosed });
  useEffect(() => {
    callbacks.current = { onNotice, onClosed };
  });

  const url = `/api/pedidos/${token}`;

  const request = useCallback(
    async <T extends object>(path: string, options: CallOptions): Promise<T | ApiError> => {
      const reading = options.method === undefined;
      const before = reading ? changes.current : ++changes.current;
      try {
        const answer = await callApi<T & Partial<ChangeAnswer>>(url + path, { ...options, key });
        if (!reading) changes.current++;
        // Una lectura que empezó antes de un cambio no puede pisar lo que ha devuelto ese cambio.
        if (answer.order && (!reading || before === changes.current)) {
          setOrder(answer.order);
          setFailure(undefined);
        }
        if (answer.notice) callbacks.current.onNotice(answer.notice);
        return answer;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.status === 401) callbacks.current.onClosed();
        return error;
      }
    },
    [key, url],
  );

  const reload = useCallback(async () => {
    const answer = await request("", {});
    if (answer instanceof ApiError) setFailure(answer.message);
  }, [request]);

  const act = useCallback(
    async (action: Action) => {
      const answer = await request("", { method: "POST", json: action });
      if (!(answer instanceof ApiError)) return undefined;
      if (answer.status === 409) await reload();
      return answer.message;
    },
    [reload, request],
  );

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

  return { order, failure, request, act, reload };
}
