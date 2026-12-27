"use client";

import { useRef, useState } from "react";
import { SubmitButton } from "@/components/ui/button";
import { Honeypot, TextArea, TextField } from "@/components/ui/field";
import { FileIcon } from "@/components/ui/icons";
import { showToast } from "@/components/ui/toast";
import { useRequestForm } from "@/components/ui/use-request-form";
import { ACCEPT, FORMATS_TEXT, rejectReason } from "@/lib/files";
import type { ContactRequest } from "@/lib/requests/schema";

export function ContactForm() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();

  const { pending, errors, failure, onSubmit, onInput } = useRequestForm({
    url: "/api/contacto",
    check: ({ message }): Record<string, string> => (message.trim() ? {} : { message: "Escribe tu mensaje." }),
    build: ({ name, email, message }) => {
      const data: ContactRequest = { name, email: email.trim(), message };
      return { data, file };
    },
    onSent: () => {
      setFile(undefined);
      showToast(
        "Mensaje enviado",
        "Hemos recibido tu mensaje correctamente. En menos de 24 horas te contactaremos por correo.",
      );
    },
  });

  const choose = (chosen: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!chosen) return;
    const reason = rejectReason(chosen.name, chosen.size);
    setFileError(reason);
    if (!reason) setFile(chosen);
  };

  return (
    <form noValidate onSubmit={onSubmit} onInput={onInput} className="relative flex flex-col gap-5">
      <div className="grid gap-5 tablet:grid-cols-2">
        <TextField label="Nombre" name="name" placeholder="Tu nombre" autoComplete="name" maxLength={120} error={errors.name} />
        <TextField label="Correo" name="email" type="email" placeholder="nombre@correo.com" autoComplete="email" maxLength={200} error={errors.email} />
      </div>
      <TextArea
        label="Mensaje"
        name="message"
        placeholder="Qué pieza necesitas, para qué es y cuántas quieres"
        maxLength={5000}
        error={errors.message}
      />
      <Honeypot />
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:gap-6">
        <SubmitButton pending={pending}>Enviar mensaje</SubmitButton>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(event) => choose(event.target.files?.[0])} />
        {file ? (
          <p className="type-note flex min-w-0 items-center gap-2">
            <FileIcon width={20} height={20} className="shrink-0" />
            <span className="truncate">{file.name}</span>
            <button type="button" onClick={() => setFile(undefined)} className="font-semibold underline underline-offset-2">
              Quitar
            </button>
          </p>
        ) : (
          <button type="button" title={FORMATS_TEXT} onClick={() => input.current?.click()} className="type-note flex items-center justify-center gap-2 font-semibold hover:underline">
            <FileIcon width={20} height={20} className="shrink-0" />
            Adjuntar archivo 3D (opcional)
          </button>
        )}
      </div>
      {(failure ?? fileError) && (
        <p role="alert" className="type-body text-error-text">
          {failure ?? fileError}
        </p>
      )}
    </form>
  );
}
