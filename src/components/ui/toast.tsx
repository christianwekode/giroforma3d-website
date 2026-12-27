"use client";

import { useEffect, useSyncExternalStore } from "react";
import { CheckIcon, CloseIcon } from "./icons";

interface Toast {
  id: number;
  title: string;
  text: string;
}

const VISIBLE_MS = 8000;

let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function update(toast: Toast | null) {
  current = toast;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function showToast(title: string, text: string) {
  update({ id: nextId++, title, text });
}

/** Avisos que aparecen abajo. Se coloca una vez, en el diseño general de la web. */
export function Toaster() {
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => update(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-6">
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex w-full max-w-[460px] animate-toast items-start gap-4 rounded-24 border border-line bg-page p-5 shadow-float"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success text-white">
            <CheckIcon width={20} height={20} strokeWidth={2} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-[15px] leading-[1.3] font-medium">{toast.title}</p>
            <p className="type-note text-muted">{toast.text}</p>
          </div>
          <button type="button" aria-label="Cerrar aviso" onClick={() => update(null)} className="text-icon hover:text-ink">
            <CloseIcon width={20} height={20} />
          </button>
        </div>
      )}
    </div>
  );
}
