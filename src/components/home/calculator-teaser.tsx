import Image from "next/image";
import visor from "@/assets/visor.webp";
import { ButtonLink } from "@/components/ui/button";
import { FileIcon } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/reveal";
import { QUOTE_PATH } from "@/lib/site";

export function CalculatorTeaser() {
  return (
    <Reveal>
      <section className="grid overflow-hidden rounded-56 bg-inverse text-white tablet:grid-cols-[405fr_341fr] desktop:grid-cols-[704fr_608fr]">
        <div className="flex flex-col items-start justify-center gap-7 px-8 py-11 tablet:p-8 desktop:gap-10 desktop:p-12">
          <div className="flex flex-col gap-3">
            <h2 className="type-h1 tablet:max-desktop:text-[30px]">
              Calcula cuánto
              <br />
              cuesta tu pieza
            </h2>
            <p className="type-body text-on-dark">
              Sube el archivo, elige material y acabado, y verás un precio aproximado sin registrarte ni esperar un
              correo.
            </p>
          </div>
          <ButtonLink href={QUOTE_PATH} variant="light">
            Abrir la calculadora
          </ButtonLink>
        </div>
        <div className="relative h-[380px] text-ink tablet:h-[460px] desktop:h-[540px]" aria-hidden>
          <Image
            src={visor}
            alt=""
            fill
            sizes="(min-width: 1200px) 608px, (min-width: 810px) 45vw, 100vw"
            className="object-cover"
          />
          <p className="absolute top-5 left-5 flex items-center gap-3 rounded-full bg-white py-3 pr-5 pl-4 desktop:top-8 desktop:left-8">
            <FileIcon />
            <span className="type-label-small">soporte-movil.stl</span>
            <span className="type-note text-muted">90 KB</span>
          </p>
          <div className="absolute right-5 bottom-5 flex flex-col gap-1 rounded-24 bg-white px-6 py-4 shadow-float desktop:right-8 desktop:bottom-8">
            <p className="type-note text-muted">2 piezas en PLA naranja</p>
            <p className="type-h3">15,97 €</p>
          </div>
        </div>
      </section>
    </Reveal>
  );
}
