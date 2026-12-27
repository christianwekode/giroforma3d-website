"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { LockIcon } from "@/components/ui/icons";
import { ApiError, type LiveOrder } from "@/lib/orders/browser";
import { MAX_TEXT } from "@/lib/orders/schema";
import type { OrderView } from "@/lib/orders/types";
import { AttachmentPicker, useAttachments } from "./attachments";

/** Para escribir a la otra parte, al final del historial. */
export function Composer({ order, live }: { order: OrderView; live: LiveOrder }) {
  const id = useId();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const attachments = useAttachments(live.request);

  if (!order.can.write) {
    return (
      <p className="type-body flex items-start gap-3 rounded-24 bg-surface p-5 text-muted">
        <LockIcon className="shrink-0" />
        El pedido está cancelado. El historial se queda solo para leer.
      </p>
    );
  }

  const empty = !text.trim() && !attachments.ready;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || empty) return;
    setPending(true);
    setFailure(undefined);
    const files = await attachments.upload();
    const problem = files instanceof ApiError ? files.message : await live.act({ action: "message", text, files });
    setPending(false);
    if (problem) return setFailure(problem);
    setText("");
    attachments.clear();
  };

  const border = failure || attachments.failed ? "border-error-text" : "border-field focus-within:border-inverse-strong";
  const recipient = order.role === "admin" ? order.name.split(/\s+/)[0] : "Giroforma3D";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className={`flex flex-col gap-4 rounded-24 border p-5 transition-colors ${border}`}>
        <label htmlFor={id} className="sr-only">
          Mensaje
        </label>
        <textarea
          id={id}
          value={text}
          disabled={pending}
          maxLength={MAX_TEXT}
          placeholder={`Escribe a ${recipient}`}
          onChange={(event) => setText(event.target.value)}
          className="type-body [field-sizing:content] min-h-21 w-full resize-none bg-transparent outline-none placeholder:text-muted max-tablet:text-base"
        />
        <fieldset disabled={pending} className="flex items-end justify-between gap-4">
          <AttachmentPicker attachments={attachments} />
          <Button type="submit" size="sm" disabled={pending || empty}>
            {pending ? "Enviando…" : "Enviar"}
          </Button>
        </fieldset>
      </div>
      {failure && (
        <p role="alert" className="type-body text-error-text">
          {failure}
        </p>
      )}
    </form>
  );
}
