"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileIcon } from "@/components/ui/icons";
import { showToast } from "@/components/ui/toast";
import { useModel, type OpenModel } from "@/lib/calculator/use-model";
import { ACCEPT, formatBytes } from "@/lib/files";
import { formatDuration, formatGrams, formatSize, formatVolume } from "@/lib/format";
import { DEFAULT_OPTIONS, colorOf, unitOf, type PrintOptions } from "@/lib/options";
import type { Estimate } from "@/lib/orders/types";
import type { Pricing } from "@/lib/pricing/config";
import { calculateQuote, printSeconds } from "@/lib/pricing/quote";
import type { QuoteAnswer } from "@/lib/requests/schema";
import { Dropzone } from "./dropzone";
import { OptionsPanel } from "./options-panel";
import { PriceBar } from "./price-bar";
import { PriceBox } from "./price-box";
import { RequestForm } from "./request-form";

const Viewer = dynamic(() => import("./viewer"), { ssr: false });

const EXAMPLE = "soporte-movil.stl";
/** Por debajo de esto, lo normal es que el archivo no esté en milímetros. */
const SUSPICIOUS_SIZE = 3;

export function Calculator({ pricing }: { pricing: Pricing }) {
  const [options, setOptions] = useState<PrintOptions>(DEFAULT_OPTIONS);
  const { state, open, reset, finalEstimate, estimate, problem, progress, retry } = useModel(options, pricing);
  const input = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLElement>(null);
  const dragging = useFileDrop(open);

  const chooseFile = () => input.current?.click();

  const openExample = async () => {
    const response = await fetch(`/ejemplo/${EXAMPLE}`);
    if (response.ok) await open(new File([await response.blob()], EXAMPLE));
  };

  const onSent = ({ path }: Partial<QuoteAnswer>) => {
    reset();
    setOptions(DEFAULT_OPTIONS);
    top.current?.scrollIntoView();
    if (path) {
      showToast(
        "Hemos recibido tu solicitud",
        "No hemos podido enviarte el correo. Guarda este enlace para ver tu pedido.",
        { href: path, label: "Ver mi pedido" },
      );
    } else {
      showToast("Te hemos enviado un correo", "Ábrelo para ver tu pedido y seguir su estado.");
    }
  };

  const model = state.status === "ready" ? state.model : undefined;
  const soon = pricing.serverSlicing ? "en unos segundos" : "al momento";

  return (
    <section ref={top} data-ready={model && ""} className="peer flex flex-col gap-6 tablet:gap-8 desktop:gap-10">
      <div className="flex flex-col gap-2">
        <h1 className="type-h1">Calcula tu presupuesto</h1>
        <p className="type-body text-muted">
          {model
            ? `Cambia las opciones y el precio se actualiza ${soon}.`
            : `Sube tu modelo, elige cómo lo quieres y verás un precio aproximado ${soon}.`}
        </p>
      </div>

      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) open(file);
        }}
      />

      {state.status === "ready" ? (
        <Configurator
          model={state.model}
          options={options}
          onChange={(change) => setOptions((previous) => ({ ...previous, ...change }))}
          pricing={pricing}
          estimate={estimate}
          finalEstimate={finalEstimate}
          problem={problem}
          progress={progress}
          onRetry={retry}
          dragging={dragging}
          onChooseFile={chooseFile}
          onSent={onSent}
        />
      ) : (
        <Dropzone state={state} dragging={dragging} onChoose={chooseFile} onExample={openExample} />
      )}
    </section>
  );
}

interface ConfiguratorProps {
  model: OpenModel;
  options: PrintOptions;
  onChange: (change: Partial<PrintOptions>) => void;
  pricing: Pricing;
  estimate?: Estimate;
  finalEstimate: () => Promise<Estimate | undefined>;
  /** Por qué no se ha podido calcular. */
  problem?: string;
  progress?: number | null;
  onRetry?: () => void;
  dragging: boolean;
  onChooseFile: () => void;
  onSent: (answer: Partial<QuoteAnswer>) => void;
}

function Configurator(props: ConfiguratorProps) {
  const { model, options, onChange, pricing, estimate, progress, onRetry } = props;
  const { finalEstimate, dragging, onChooseFile, onSent } = props;
  const priceBox = useRef<HTMLElement>(null);
  const boxBelow = useIsBelow(priceBox);
  const snapshot = useRef<() => Promise<Blob | null>>(undefined);
  const keepSnapshot = useCallback((take: () => Promise<Blob | null>) => {
    snapshot.current = take;
  }, []);

  const { pieces } = model.info;
  const unit = unitOf(pieces);
  const problem = !model.fits
    ? `${pieces > 1 ? "Una de las piezas" : "La pieza"} no cabe entera en nuestra impresora (${formatSize(pricing.buildVolume)}). Envíanos la solicitud y te decimos si se puede hacer en partes y cuánto costaría.`
    : props.problem;
  const quote = estimate && !problem ? calculateQuote(estimate, options, pricing) : undefined;
  const updating = progress !== undefined;
  const tiny = Math.max(...model.info.size) < SUSPICIOUS_SIZE;

  return (
    <>
      <div className="grid gap-8 desktop:grid-cols-[760fr_520fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <div
            className={`relative h-[380px] overflow-hidden rounded-56 bg-linear-to-b from-[#ededed] to-[#e9e9e9] tablet:h-[600px] desktop:h-auto desktop:min-h-[781px] desktop:flex-1 ${dragging ? "outline-2 -outline-offset-2 outline-inverse-strong" : ""}`}
          >
            <Viewer
              beds={model.beds}
              color={colorOf(options.color).hex}
              bedSize={[pricing.buildVolume[0], pricing.buildVolume[1]]}
              label={model.file.name}
              unsupported="Tu navegador no puede mostrar el modelo en 3D, pero el precio se calcula igual."
              onReady={keepSnapshot}
            />
            <div className="absolute top-6 left-6 flex max-w-[calc(100%-48px)] items-center gap-3 rounded-full bg-white py-3 pr-5 pl-4">
              <FileIcon className="shrink-0" />
              <span className="type-label-small truncate">{model.file.name}</span>
              <span className="type-note hidden shrink-0 text-muted tablet:inline">{formatBytes(model.file.size)}</span>
              <button type="button" onClick={onChooseFile} className="type-label-small shrink-0 underline underline-offset-3">
                Cambiar
              </button>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 tablet:grid-cols-4 tablet:gap-6">
            <Spec label={pieces > 1 ? "Pieza más grande" : "Medidas"} value={formatSize(model.info.size)} />
            <Spec label="Volumen" value={formatVolume(model.info.volume)} />
            <Spec label={`Peso por ${unit}`} value={quote ? formatGrams(estimate!.grams) : "-"} updating={updating} />
            <Spec label={`Tiempo por ${unit}`} value={quote ? formatDuration(printSeconds(estimate!, 1)) : "-"} updating={updating} />
          </dl>
          {pieces > 1 && (
            <p className="type-body text-muted">
              El archivo trae {pieces} piezas y las hemos colocado juntas
              {model.beds.length > 1 ? `, en ${model.beds.length} tandas de impresión` : ""}. Todas llevan el mismo
              material y color; si quieres otra cosa, dínoslo en los comentarios.
            </p>
          )}
          {tiny && (
            <p role="status" className="type-body text-error-text">
              La pieza mide muy poco. Comprueba que has exportado el archivo en milímetros.
            </p>
          )}
        </div>
        <OptionsPanel pieces={pieces} options={options} onChange={onChange} />
      </div>

      <PriceBox
        ref={priceBox}
        fileName={model.file.name}
        pieces={pieces}
        options={options}
        quote={quote}
        problem={problem}
        progress={progress}
        onRetry={props.problem && model.fits ? onRetry : undefined}
      >
        <RequestForm
          model={model}
          options={options}
          finalEstimate={finalEstimate}
          preview={async () => (await snapshot.current?.()) ?? undefined}
          onSent={onSent}
        />
      </PriceBox>
      <PriceBar visible={boxBelow} quote={quote} problem={problem} updating={updating} />
    </>
  );
}

function Spec({ label, value, updating }: { label: string; value: string; updating?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-note text-muted">{label}</dt>
      <dd className={`type-label transition-opacity ${updating ? "opacity-50" : ""}`}>{value}</dd>
    </div>
  );
}

/** Acepta archivos soltados en cualquier punto de la página. */
function useFileDrop(onFile: (file: File) => void) {
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onFile);
  useEffect(() => {
    handler.current = onFile;
  }, [onFile]);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth++;
      setDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (hasFiles(event) && --depth <= 0) setDragging(false);
    };
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) handler.current(file);
    };
    const events = { dragenter: enter, dragleave: leave, dragover: over, drop };
    for (const [name, listener] of Object.entries(events)) window.addEventListener(name, listener as EventListener);
    return () => {
      for (const [name, listener] of Object.entries(events)) window.removeEventListener(name, listener as EventListener);
    };
  }, []);

  return dragging;
}

/** `true` mientras el elemento queda por debajo de lo que se ve en pantalla. */
function useIsBelow(ref: React.RefObject<HTMLElement | null>) {
  const [below, setBelow] = useState(false);
  const update = useCallback(([entry]: IntersectionObserverEntry[]) => {
    setBelow(!entry.isIntersecting && entry.boundingClientRect.top > 0);
  }, []);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(update, { rootMargin: "0px 0px -120px 0px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, update]);
  return below;
}
