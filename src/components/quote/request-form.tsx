import Link from "next/link";
import { SubmitButton } from "@/components/ui/button";
import { Honeypot, TextArea, TextField } from "@/components/ui/field";
import { useRequestForm } from "@/components/ui/use-request-form";
import type { OpenModel } from "@/lib/calculator/use-model";
import type { PrintOptions } from "@/lib/options";
import type { QuoteAnswer, QuoteRequest } from "@/lib/requests/schema";
import type { SliceEstimate } from "@/lib/slicer/types";

interface RequestFormProps {
  model: OpenModel;
  options: PrintOptions;
  /** Resultado del cálculo, esperando a que termine si hace falta. */
  finalEstimate: () => Promise<SliceEstimate | undefined>;
  /** Foto de la pieza para los correos. */
  preview: () => Promise<Blob | undefined>;
  onSent: (answer: Partial<QuoteAnswer>) => void;
}

export function RequestForm({ model, options, finalEstimate, preview, onSent }: RequestFormProps) {
  const { pending, errors, failure, onSubmit, onInput } = useRequestForm<Partial<QuoteAnswer>>({
    url: "/api/presupuesto",
    build: async ({ name, email, phone, comments }) => {
      const estimate = await finalEstimate();
      const data: QuoteRequest = {
        name,
        email: email.trim(),
        phone,
        comments,
        options,
        model: model.info,
        estimate: estimate
          ? { grams: estimate.grams, supportGrams: estimate.supportGrams, seconds: estimate.seconds }
          : null,
      };
      return { data, file: model.file, preview: await preview() };
    },
    onSent,
  });

  return (
    <form noValidate onSubmit={onSubmit} onInput={onInput} className="relative flex flex-col gap-5">
      <div className="grid gap-5 tablet:grid-cols-2 desktop:grid-cols-3">
        <TextField label="Nombre" name="name" placeholder="Tu nombre" autoComplete="name" maxLength={120} error={errors.name} />
        <TextField label="Correo" name="email" type="email" placeholder="nombre@correo.com" autoComplete="email" maxLength={200} error={errors.email} />
        <div className="flex tablet:col-span-2 desktop:col-span-1">
          <TextField label="Teléfono (opcional)" name="phone" type="tel" placeholder="600 000 000" autoComplete="tel" maxLength={40} />
        </div>
      </div>
      <TextArea label="Comentarios (opcional)" name="comments" placeholder="Para qué es la pieza o si la necesitas en una fecha" maxLength={3000} />
      <Honeypot />
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center">
        <SubmitButton pending={pending}>Enviar solicitud</SubmitButton>
        <p className="type-note text-muted">
          Usamos tus datos solo para responderte. Más información en{" "}
          <Link href="/privacidad" target="_blank" className="underline hover:text-ink">
            privacidad
          </Link>
          .
        </p>
      </div>
      {failure && (
        <p role="alert" className="type-body text-error-text">
          {failure}
        </p>
      )}
    </form>
  );
}
