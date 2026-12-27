import type { ReactNode } from "react";

interface OptionCardProps {
  name: string;
  checked: boolean;
  onSelect: () => void;
  className?: string;
  children: ReactNode;
}

export const optionCard =
  "relative rounded-16 bg-surface p-4 outline-1 -outline-offset-1 outline-line transition-colors has-[input:checked]:bg-accent-soft has-[input:checked]:outline-2 has-[input:checked]:-outline-offset-2 has-[input:checked]:outline-accent";

/** Opción de un grupo de la que solo se puede elegir una. */
export function OptionCard({ name, checked, onSelect, className = "gap-1", children }: OptionCardProps) {
  return (
    <label
      className={`flex cursor-pointer flex-col hover:not-has-[input:checked]:bg-surface-strong has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent has-[input:focus-visible]:ring-offset-2 ${optionCard} ${className}`}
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
