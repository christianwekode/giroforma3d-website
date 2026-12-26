import { useId, type ComponentProps } from "react";

interface Common {
  label: string;
  error?: string;
}

const input =
  "w-full bg-white px-6 text-base tablet:text-[14px] outline-1 -outline-offset-1 outline-transparent transition-[outline-color] hover:outline-line focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-inverse-strong aria-invalid:outline-2 aria-invalid:-outline-offset-2 aria-invalid:outline-error";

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

export function TextField({ label, error, ...props }: Common & ComponentProps<"input">) {
  const { id, message, control } = useField(error);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <input className={`${input} h-14 rounded-full`} {...control} {...props} />
      {message}
    </div>
  );
}

export function TextArea({ label, error, ...props }: Common & ComponentProps<"textarea">) {
  const { id, message, control } = useField(error);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="type-label">
        {label}
      </label>
      <textarea className={`${input} h-[139px] resize-none rounded-30 py-6`} {...control} {...props} />
      {message}
    </div>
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
