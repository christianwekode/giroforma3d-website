import type { ReactNode, Ref } from "react";
import { textLink } from "@/components/ui/button";
import { formatDays, formatDuration, formatEuros, formatGrams } from "@/lib/format";
import { describeOptions, describeQuantity, unitOf, type PrintOptions } from "@/lib/options";
import type { Quote } from "@/lib/pricing/quote";

interface PriceBoxProps {
  ref: Ref<HTMLElement>;
  fileName: string;
  /** Piezas que trae el archivo. */
  pieces: number;
  options: PrintOptions;
  quote?: Quote;
  /** Por qué no hay precio automático. */
  problem?: string;
  /** Avance del laminado, de 0 a 1. Es `null` si está en marcha pero no se sabe cuánto lleva. */
  progress?: number | null;
  onRetry?: () => void;
  children: ReactNode;
}

export function PriceBox({ ref, fileName, pieces, options, quote, problem, progress, onRetry, children }: PriceBoxProps) {
  const summary = (
    <>
      <p className="type-label break-words">
        {fileName}, {describeQuantity(options.quantity, pieces)}
      </p>
      <p className="type-body text-muted">{describeOptions(options)}</p>
    </>
  );

  return (
    <section
      ref={ref}
      id="solicitud"
      aria-label="Precio y solicitud"
      className="flex scroll-mt-6 flex-col gap-6 rounded-40 bg-surface-strong p-8 desktop:gap-10 desktop:rounded-56 desktop:p-10 desktop:pl-11"
    >
      <div className="flex flex-col gap-6 desktop:flex-row desktop:items-center desktop:gap-15">
        <div aria-live="polite" className="shrink-0 border-line max-desktop:border-b max-desktop:pb-6 desktop:min-w-[238px] desktop:border-r desktop:py-1 desktop:pr-8">
          <Price pieces={pieces} quote={quote} problem={problem} progress={progress} />
        </div>
        {quote ? (
          <Breakdown quote={quote} options={options} updating={progress !== undefined} />
        ) : (
          <div className="flex flex-1 flex-col items-start gap-3">
            <p className="type-body text-muted">{problem}</p>
            {onRetry && (
              <button type="button" onClick={onRetry} className={textLink}>
                Volver a intentarlo
              </button>
            )}
          </div>
        )}
        <div className="hidden w-[340px] shrink-0 flex-col gap-1 desktop:flex">{summary}</div>
      </div>

      <div className="grid gap-6 border-line max-desktop:border-t max-desktop:pt-6 desktop:grid-cols-[238px_1fr] desktop:gap-15 desktop:border-t desktop:pt-10">
        <div className="flex flex-col gap-2 desktop:gap-3">
          <h2 className="type-h3">Solicita tu impresión</h2>
          <p className="type-body text-muted">
            Revisamos el archivo y te escribimos con el precio final. No imprimimos nada hasta que lo confirmes.
          </p>
        </div>
        <div className="flex flex-col gap-1 desktop:hidden">{summary}</div>
        {children}
      </div>
    </section>
  );
}

function Price({ pieces, quote, problem, progress }: Pick<PriceBoxProps, "pieces" | "quote" | "problem" | "progress">) {
  if (problem) {
    return (
      <>
        <p className="type-body text-muted">Precio</p>
        <p className="type-h2 mt-1">A consultar</p>
      </>
    );
  }
  if (!quote) {
    return (
      <>
        <p className="type-body text-muted">Calculando el precio</p>
        <div className="mt-5 mb-6 h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-line">
          {progress === null ? (
            <div className="h-full w-2/5 animate-loading rounded-full bg-inverse-strong" />
          ) : (
            <div
              className="h-full rounded-full bg-inverse-strong transition-[width] duration-200"
              style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
            />
          )}
        </div>
        <p className="type-body text-muted">{pieces > 1 ? "Laminando tus piezas" : "Laminando tu pieza"}</p>
      </>
    );
  }
  return (
    <div className={`transition-opacity ${progress === undefined ? "" : "opacity-50"}`}>
      <p className="type-body text-muted">{progress === null ? "Actualizando el precio" : "Precio aproximado"}</p>
      <div className="flex items-baseline justify-between gap-4 desktop:flex-col desktop:gap-0">
        <p className="type-h1 whitespace-nowrap">{formatEuros(quote.total)}</p>
        <p className="type-body whitespace-nowrap text-muted">{formatEuros(quote.perUnit)} por {unitOf(pieces)}</p>
      </div>
    </div>
  );
}

function Breakdown({ quote, options, updating }: { quote: Quote; options: PrintOptions; updating: boolean }) {
  const lines = [
    [`Material, ${formatGrams(quote.grams)} de ${options.material}`, formatEuros(quote.material)],
    [`Impresión, ${formatDuration(quote.seconds)}`, formatEuros(quote.printing)],
    ["Preparación", formatEuros(quote.setup)],
    ...(quote.minimumExtra ? [["Hasta el pedido mínimo", formatEuros(quote.minimumExtra)]] : []),
  ];
  return (
    <dl className={`type-body flex flex-1 flex-col gap-3 transition-opacity ${updating ? "opacity-50" : ""}`}>
      {lines.map(([label, value]) => (
        <Line key={label} label={label} value={value} />
      ))}
      <div className="border-line max-desktop:mt-3 max-desktop:border-t max-desktop:pt-6">
        <Line label="Plazo estimado" value={formatDays(quote.deliveryDays)} />
      </div>
    </dl>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  );
}
