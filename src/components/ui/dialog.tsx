"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "./button";
import { FormError } from "./field";
import { CloseIcon } from "./icons";

interface DialogProps {
  title: string;
  text?: string;
  /** Botón principal. */
  confirm: string;
  /** Si no devuelve nada, ha ido bien y se cierra. Un texto es un error, y vacío si ya se enseña junto a un campo. */
  onConfirm: () => Promise<string | undefined | void>;
  onClose: () => void;
  children?: ReactNode;
}

/** Ventana con un formulario sobre la página. Se monta al abrirla y se desmonta al cerrarla. */
export function Dialog({ title, text, confirm, onConfirm, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setFailure(undefined);
    const problem = await onConfirm();
    setPending(false);
    if (problem === undefined) return onClose();
    setFailure(problem);
    if (!problem) dialog.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-48px)] max-w-[560px] animate-dialog rounded-40 bg-page p-8 text-ink shadow-float backdrop:bg-inverse-strong/60"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="type-h3">
              {title}
            </h2>
            <button type="button" aria-label="Cerrar" disabled={pending} onClick={onClose} className="-m-1 shrink-0 p-1 hover:text-icon">
              <CloseIcon />
            </button>
          </div>
          {text && <p className="type-body text-muted">{text}</p>}
        </div>
        {children && <div className="flex flex-col gap-5">{children}</div>}
        <FormError>{failure}</FormError>
        <div className="grid gap-3 tablet:grid-cols-2">
          <Button variant="outline" size="sm" disabled={pending} onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Un momento…" : confirm}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
