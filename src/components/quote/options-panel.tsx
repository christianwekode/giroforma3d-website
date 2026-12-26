import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { MinusIcon, PlusIcon } from "@/components/ui/icons";
import {
  COLORS,
  FINISHES,
  FINISH_IDS,
  INFILL_PRESETS,
  MATERIALS,
  MATERIAL_IDS,
  MAX_QUANTITY,
  colorOf,
  unitName,
  type PrintOptions,
} from "@/lib/options";
import { CustomInfillIcon, InfillPattern } from "./infill-pattern";

interface OptionsPanelProps {
  /** Piezas que trae el archivo. */
  pieces: number;
  options: PrintOptions;
  onChange: (change: Partial<PrintOptions>) => void;
}

export function OptionsPanel({ pieces, options, onChange }: OptionsPanelProps) {
  return (
    <div className="flex flex-col gap-8">
      <Group title="Material">
        <div className="grid gap-2 tablet:grid-cols-2 tablet:gap-3">
          {MATERIAL_IDS.map((id) => (
            <OptionCard key={id} name="material" checked={options.material === id} onSelect={() => onChange({ material: id })}>
              <span className="type-label">{id}</span>
              <span className="type-note text-muted">{MATERIALS[id].summary}</span>
            </OptionCard>
          ))}
        </div>
      </Group>

      <Group title="Color" hint={colorOf(options.color).name}>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((color) => (
            <Swatch
              key={color.id}
              name={color.name}
              hex={color.hex}
              checked={options.color === color.id}
              onSelect={() => onChange({ color: color.id })}
            />
          ))}
        </div>
      </Group>

      <Group title="Acabado">
        <div className="grid grid-cols-3 gap-2 tablet:gap-3">
          {FINISH_IDS.map((id) => (
            <OptionCard key={id} name="acabado" checked={options.finish === id} onSelect={() => onChange({ finish: id })}>
              <span className="type-label">{FINISHES[id].name}</span>
              <span className="type-note text-muted">
                {FINISHES[id].print.layerHeight.toLocaleString("es-ES", { minimumFractionDigits: 2 })} mm
              </span>
            </OptionCard>
          ))}
        </div>
      </Group>

      <Group title="Relleno" hint="Material dentro de la pieza">
        <InfillOptions value={options.infill} onChange={(infill) => onChange({ infill })} />
      </Group>

      <Quantity pieces={pieces} value={options.quantity} onChange={(quantity) => onChange({ quantity })} />
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3.5">
      <div className="flex items-center justify-between gap-4">
        <legend className="type-h5 float-left">{title}</legend>
        {hint && <span className="type-body text-muted">{hint}</span>}
      </div>
      {children}
    </fieldset>
  );
}

interface OptionCardProps {
  name: string;
  checked: boolean;
  onSelect: () => void;
  className?: string;
  children: ReactNode;
}

const card =
  "relative rounded-16 bg-surface p-4 outline-1 -outline-offset-1 outline-line transition-colors has-[input:checked]:bg-accent-soft has-[input:checked]:outline-2 has-[input:checked]:-outline-offset-2 has-[input:checked]:outline-accent";

function OptionCard({ name, checked, onSelect, className = "gap-1", children }: OptionCardProps) {
  return (
    <label
      className={`flex cursor-pointer flex-col hover:not-has-[input:checked]:bg-surface-strong has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent has-[input:focus-visible]:ring-offset-2 ${card} ${className}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      {children}
      {checked && <Check />}
    </label>
  );
}

function Check() {
  return (
    <span aria-hidden className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-accent">
      <svg width="8" height="6" viewBox="0 0 8 6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M.9 3.1 3 5.1 7.1.9" />
      </svg>
    </span>
  );
}

function Swatch({ name, hex, checked, onSelect }: { name: string; hex: string; checked: boolean; onSelect: () => void }) {
  return (
    <label className="group relative flex size-11 cursor-pointer items-center justify-center rounded-full outline-3 -outline-offset-3 outline-transparent transition-[outline-color] hover:outline-line has-[input:checked]:outline-accent has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent has-[input:focus-visible]:ring-offset-2">
      <input type="radio" name="color" aria-label={name} checked={checked} onChange={onSelect} className="sr-only" />
      <span className="size-8 rounded-full border border-line" style={{ background: hex }} />
      <span
        aria-hidden
        className="type-note pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 translate-y-1 rounded-[8px] bg-inverse-strong px-2.5 py-1.5 whitespace-nowrap text-white opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100 group-has-[input:focus-visible]:translate-y-0 group-has-[input:focus-visible]:opacity-100"
      >
        {name}
      </span>
    </label>
  );
}

function InfillOptions({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [custom, setCustom] = useState(false);
  return (
    <div className="grid grid-cols-2 gap-2 tablet:grid-cols-4 tablet:gap-3">
      {INFILL_PRESETS.map((preset) => {
        const checked = !custom && value === preset.value;
        return (
          <OptionCard
            key={preset.value}
            name="relleno"
            className="gap-3"
            checked={checked}
            onSelect={() => {
              setCustom(false);
              onChange(preset.value);
            }}
          >
            <span className={checked ? "text-accent" : ""}>
              <InfillPattern value={preset.value} />
            </span>
            <span className="flex flex-col gap-1">
              <span className="type-label">{preset.value} %</span>
              <span className="type-note text-muted">{preset.name}</span>
            </span>
          </OptionCard>
        );
      })}
      <CustomInfill active={custom} value={value} onActivate={() => setCustom(true)} onChange={onChange} />
    </div>
  );
}

interface CustomInfillProps {
  active: boolean;
  value: number;
  onActivate: () => void;
  onChange: (value: number) => void;
}

function CustomInfill({ active, value, onActivate, onChange }: CustomInfillProps) {
  const sliderId = useId();
  return (
    <div className={`col-span-full flex flex-col gap-4 ${card} ${active ? "" : "hover:bg-surface-strong"}`}>
      <div className="flex items-center gap-4">
        <label className="relative flex flex-1 cursor-pointer items-center gap-4 rounded-10 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent has-[input:focus-visible]:ring-offset-2">
          <input type="radio" name="relleno" checked={active} onChange={onActivate} className="sr-only" />
          <span className={active ? "text-accent" : ""}>{active ? <InfillPattern value={value} /> : <CustomInfillIcon />}</span>
          <span className="flex flex-col gap-1">
            <span className="type-label">Personalizado</span>
            <span className="type-note text-muted">
              {active ? "Mueve el control o escribe el valor" : "Elige el porcentaje que quieras"}
            </span>
          </span>
        </label>
        {active && (
          <span className="type-label flex h-[46px] items-center gap-1 rounded-full border border-line bg-white px-4 focus-within:border-accent">
            <NumberInput label="Porcentaje de relleno" value={value} min={0} max={100} onChange={onChange} className="w-9 text-right" />%
          </span>
        )}
      </div>
      {active && (
        <div className="flex flex-col gap-2">
          <label htmlFor={sliderId} className="sr-only">
            Relleno
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            value={value}
            onChange={(event) => onChange(Number(event.target.value))}
            className="slider"
            style={{ "--value": `${value}%` } as CSSProperties}
          />
          <div className="type-note flex justify-between text-muted" aria-hidden>
            <span>0 %</span>
            <span>100 %</span>
          </div>
        </div>
      )}
    </div>
  );
}

interface QuantityProps {
  pieces: number;
  value: number;
  onChange: (value: number) => void;
}

function Quantity({ pieces, value, onChange }: QuantityProps) {
  const unit = unitName(pieces, 1);
  const button =
    "flex size-12 shrink-0 items-center justify-center rounded-12 bg-surface-strong transition-colors hover:bg-hover disabled:text-line-strong disabled:hover:bg-surface-strong";
  return (
    <div role="group" aria-label="Cantidad" className="flex flex-col gap-3.5">
      <span className="type-h5">Cantidad</span>
      <div className="flex h-16 items-center gap-2 rounded-16 border border-field p-[7px] focus-within:border-inverse-strong">
        <button type="button" aria-label={`Quitar ${pieces > 1 ? "un" : "una"} ${unit}`} disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}>
          <MinusIcon />
        </button>
        <label className="flex flex-1 cursor-text items-baseline justify-center gap-1.5 py-2.5">
          <NumberInput
            label={`Número de ${unitName(pieces, 2)}`}
            value={value}
            min={1}
            max={MAX_QUANTITY}
            onChange={onChange}
            className="type-h5 [field-sizing:content] min-w-4 text-center"
          />
          <span aria-hidden className="type-body text-muted">
            {unitName(pieces, value)}
          </span>
        </label>
        <button
          type="button"
          aria-label={`Añadir ${pieces > 1 ? "un" : "una"} ${unit}`}
          disabled={value >= MAX_QUANTITY}
          onClick={() => onChange(value + 1)}
          className={button}
        >
          <PlusIcon />
        </button>
      </div>
    </div>
  );
}

interface NumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  className: string;
}

/** Deja borrar y escribir con libertad, y corrige el valor al salir. */
function NumberInput({ label, value, min, max, onChange, className }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={draft ?? value}
      size={3}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const text = event.target.value.replace(/\D/g, "").slice(0, String(max).length);
        setDraft(text);
        const number = Number(text);
        if (text && number >= min && number <= max) onChange(number);
      }}
      onBlur={() => {
        if (draft) onChange(Math.min(max, Math.max(min, Number(draft))));
        setDraft(null);
      }}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      className={`bg-transparent outline-none ${className}`}
    />
  );
}
