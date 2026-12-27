import { useId, type ComponentProps } from "react";
import { ChevronDownIcon, WarningIcon } from "./icons";

interface Common {
  label: string;
  error?: string;
  /** Fondo gris, para cuando el campo está sobre blanco. */
  soft?: boolean;
}

const input = (soft?: boolean) =>
  `w-full ${soft ? "bg-surface-strong" : "bg-white"} px-6 text-base tablet:text-[14px] outline-1 -outline-offset-1 outline-transparent transition-[outline-color] hover:outline-line focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-inverse-strong aria-invalid:outline-2 aria-invalid:-outline-offset-2 aria-invalid:outline-error`;

function useField(error?: string) {
  const id = useId();
  const errorId = `${id}-error`;
  return {
    id,
    message: error && (
      <p id={errorId} className="type-note px-6 text-error-text">
        {error}
      </p>
    ),
    control: { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? errorId : undefined },
  };
}

export function TextField({ label, error, soft, ...props }: Common & ComponentProps<"input">) {
  const { id, message, control } = useField(error);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <input className={`${input(soft)} h-14 rounded-full`} {...control} {...props} />
      {message}
    </div>
  );
}

export function TextArea({ label, error, soft, ...props }: Common & ComponentProps<"textarea">) {
  const { id, message, control } = useField(error);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <textarea className={`${input(soft)} h-[139px] resize-none rounded-30 py-6`} {...control} {...props} />
      {message}
    </div>
  );
}

export function SelectField({ label, error, soft, children, ...props }: Common & ComponentProps<"select">) {
  const { id, message, control } = useField(error);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <div className="relative">
        <select className={`${input(soft)} h-14 appearance-none rounded-full pr-14`} {...control} {...props}>
          {children}
        </select>
        <ChevronDownIcon width={20} height={20} className="pointer-events-none absolute top-1/2 right-6 -translate-y-1/2 text-icon" />
      </div>
      {message}
    </div>
  );
}

/** Aviso de error de un formulario entero. */
export function FormError({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="type-body flex items-start gap-3 rounded-24 bg-error-soft p-5 text-error-text">
      <WarningIcon className="shrink-0" />
      {children}
    </p>
  );
}

/** Campo oculto para las personas. Si llega relleno, lo ha escrito un robot. */
export function Honeypot() {
  return (
    <div aria-hidden className="absolute -left-[9999px]">
      <label>
        No rellenes este campo
        <input name="web" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}
