import { ButtonLink } from "@/components/ui/button";
import { formatEuros } from "@/lib/format";
import type { Quote } from "@/lib/pricing/quote";

interface PriceBarProps {
  visible: boolean;
  quote?: Quote;
  problem?: string;
  /** El precio que se ve es el de antes de cambiar las opciones. */
  updating: boolean;
}

/** Barra fija con el precio mientras la caja de solicitud no se ve en pantalla. */
export function PriceBar({ visible, quote, problem, updating }: PriceBarProps) {
  return (
    <div
      inert={!visible}
      className={`gutter fixed inset-x-0 bottom-0 z-30 flex h-[85px] items-center justify-between border-t border-line bg-page transition-transform duration-300 ease-settle ${visible ? "" : "translate-y-full"}`}
    >
      <div className="flex flex-col gap-1">
        <p className="type-note text-muted">Precio aproximado</p>
        <p className={`text-[21px] leading-[1.2] tabular-nums transition-opacity ${quote && updating ? "opacity-50" : ""}`}>
          {problem ? "A consultar" : quote ? formatEuros(quote.total) : "Calculando…"}
        </p>
      </div>
      <ButtonLink href="#solicitud" size="sm">
        Solicitar
      </ButtonLink>
    </div>
  );
}
