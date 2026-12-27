"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { LogoutIcon } from "@/components/ui/icons";
import { ADMIN_KEY, saveKey, useKey } from "@/lib/orders/browser";
import { SITE } from "@/lib/site";
import { AdminLogin } from "./admin-login";

const SessionContext = createContext("");

/** Clave de la sesión abierta. Solo dentro de `AdminGate`. */
export const useAdminSession = () => useContext(SessionContext);

export const closeSession = () => saveKey(ADMIN_KEY, null);

/** Pide la contraseña y, con la sesión abierta, enseña la página con la barra de administración. */
export function AdminGate({ children }: { children: ReactNode }) {
  const key = useKey(ADMIN_KEY);
  if (key === undefined) return null;
  if (key === null) return <AdminLogin />;
  return (
    <SessionContext value={key}>
      <header className="gutter flex h-20 items-center justify-between border-b border-line tablet:h-22 desktop:h-24">
        <div className="flex items-center gap-4">
          <Link href="/admin" className="text-[24px] leading-[1.2] font-medium">
            {SITE.name}
          </Link>
          <span className="type-label-small hidden rounded-full bg-surface-strong px-3 py-1 tablet:block">Administración</span>
        </div>
        <nav aria-label="Administración" className="flex items-center gap-8 font-nav text-[16px] leading-4 font-medium text-nav">
          <Link href="/admin" className="hidden hover:underline tablet:block">
            Pedidos
          </Link>
          <button type="button" onClick={closeSession} className="-m-2 flex items-center gap-2 p-2 hover:underline">
            <LogoutIcon width={20} height={20} />
            <span className="max-tablet:sr-only">Cerrar sesión</span>
          </button>
        </nav>
      </header>
      <main className="gutter flex-1 overflow-x-clip pt-8 pb-16 desktop:pt-10 desktop:pb-30">{children}</main>
    </SessionContext>
  );
}
