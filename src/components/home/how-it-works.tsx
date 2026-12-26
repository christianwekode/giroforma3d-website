import Image from "next/image";
import impresora from "@/assets/impresora.webp";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { FORMATS_TEXT } from "@/lib/files";
import { QUOTE_PATH } from "@/lib/site";

const STEPS = [
  { title: "Sube tu archivo", text: `${FORMATS_TEXT}.` },
  {
    title: "Elige cómo lo quieres",
    text: "Material, color, acabado y cantidad. El precio cambia mientras eliges.",
  },
  {
    title: "Envía la solicitud",
    text: "Revisamos el archivo, te confirmamos el precio final y la imprimimos.",
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="grid gap-4 desktop:grid-cols-[796fr_492fr] desktop:gap-6">
      <Reveal className="h-60 tablet:h-[420px] desktop:h-full desktop:min-h-[620px]">
        <div className="relative size-full overflow-hidden rounded-40 tablet:rounded-56">
          <Image
            src={impresora}
            alt="Impresora 3D terminando un jarrón naranja"
            fill
            sizes="(min-width: 1200px) 796px, 100vw"
            className="object-cover"
          />
        </div>
      </Reveal>
      <Reveal delay={100}>
        <div className="flex h-full flex-col items-start justify-center gap-8 rounded-40 bg-surface px-6 py-8 tablet:gap-11 tablet:rounded-56 tablet:p-11 desktop:py-12">
          <h2 className="type-h2">Cómo funciona</h2>
          <ol className="flex flex-col gap-8">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-5">
                <span className="type-label flex size-11 shrink-0 items-center justify-center rounded-full bg-page">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="type-h5">{step.title}</h3>
                  <p className="type-body text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <ButtonLink href={QUOTE_PATH}>Calcular presupuesto</ButtonLink>
        </div>
      </Reveal>
    </section>
  );
}
