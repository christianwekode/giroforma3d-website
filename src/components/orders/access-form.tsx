"use client";

import { useState, type FormEvent } from "react";
import { Button, textLink } from "@/components/ui/button";
import { FormError, TextField } from "@/components/ui/field";
import { LockIcon } from "@/components/ui/icons";
import { ApiError, callApi, orderKey, saveKey } from "@/lib/orders/browser";
import { SITE } from "@/lib/site";
import { AccessCard } from "./access-card";

/** El cliente entra en su pedido con el correo con el que hizo la solicitud. */
export function AccessForm({ token }: { token: string }) {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; blocked: boolean }>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !email.trim()) return;
    setPending(true);
    try {
      const { key } = await callApi<{ key: string }>(`/api/pedidos/${token}/acceso`, { method: "POST", json: { email } });
      saveKey(orderKey(token), key);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      setFailure({ message: error.message, blocked: error.status === 429 });
      setPending(false);
    }
  };

  return (
    <AccessCard icon={<LockIcon />} title="Entra en tu pedido" text="Escribe el correo con el que hiciste la solicitud.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <FormError>{failure?.message}</FormError>
        <TextField
          label="Correo"
          type="email"
          autoComplete="email"
          placeholder="nombre@correo.com"
          value={email}
          maxLength={200}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={pending || failure?.blocked}>
          {pending ? "Entrando…" : "Ver pedido"}
        </Button>
      </form>
      <div className="flex flex-col items-start gap-2">
        <p className="type-note text-muted">¿No recuerdas el correo?</p>
        <a href={`mailto:${SITE.email}`} className={textLink}>
          Escríbenos
        </a>
      </div>
    </AccessCard>
  );
}
