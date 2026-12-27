"use client";

import { useState, type FormEvent } from "react";
import { AccessCard } from "@/components/orders/access-card";
import { Button } from "@/components/ui/button";
import { FormError, TextField } from "@/components/ui/field";
import { ADMIN_KEY, ApiError, callApi, saveKey } from "@/lib/orders/browser";
import { SITE } from "@/lib/site";

export function AdminLogin() {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const json = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    try {
      const { key } = await callApi<{ key: string }>("/api/admin/sesion", { method: "POST", json });
      saveKey(ADMIN_KEY, key);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      setFailure(error.message);
      setPending(false);
    }
  };

  return (
    <main className="gutter flex flex-1 flex-col gap-8 py-16 desktop:gap-10 desktop:py-30">
      <p className="text-center text-[24px] leading-[1.2] font-medium">{SITE.name}</p>
      <AccessCard title="Administración" text="Entra para gestionar los pedidos.">
        <form noValidate onSubmit={submit} className="flex flex-col gap-6">
          <FormError>{failure}</FormError>
          <div className="flex flex-col gap-5">
            {/* Sin `type="email"`: el usuario puede no ser un correo. */}
            <TextField label="Correo" name="user" inputMode="email" autoComplete="username" autoCapitalize="none" maxLength={200} />
            <TextField label="Contraseña" name="password" type="password" autoComplete="current-password" maxLength={500} />
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Entrando…" : "Entrar"}
          </Button>
        </form>
        <p className="type-note text-muted">La sesión se queda abierta en este dispositivo hasta que la cierres.</p>
      </AccessCard>
    </main>
  );
}
