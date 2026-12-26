import { useId } from "react";

/** Corte de la pieza con la trama del relleno, más cerrada cuanto mayor es el porcentaje. */
export function InfillPattern({ value }: { value: number }) {
  const id = useId();
  const gap = 15 - value / 8;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" stroke="currentColor" aria-hidden="true" className="shrink-0">
      <defs>
        <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="translate(28 28) rotate(45)">
          <path d={`M0 0H${gap}M0 0V${gap}`} strokeWidth="2" />
        </pattern>
      </defs>
      <rect
        x="2"
        y="2"
        width="52"
        height="52"
        rx="8"
        strokeWidth="2.4"
        fill={value >= 95 ? "currentColor" : value > 0 ? `url(#${id})` : "none"}
      />
    </svg>
  );
}

export function CustomInfillIcon() {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0">
      <rect x="2" y="2" width="52" height="52" rx="8" strokeDasharray="5 3" />
      <path d="M15 21h14M37 21h4M15 35h4M27 35h14" strokeWidth="2" strokeLinecap="round" />
      <circle cx="33" cy="21" r="4" strokeWidth="2" />
      <circle cx="23" cy="35" r="4" strokeWidth="2" />
    </svg>
  );
}
