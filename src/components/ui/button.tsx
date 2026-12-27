import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const VARIANTS = {
  primary: { base: "bg-inverse text-white", fill: "bg-hover", hover: "text-ink" },
  secondary: { base: "border border-inverse-strong text-ink", fill: "bg-inverse-strong", hover: "text-white" },
  outline: { base: "border border-line-strong text-ink", fill: "bg-inverse-strong", hover: "text-white" },
  light: { base: "bg-white text-ink", fill: "bg-hover-dark", hover: "text-white" },
};

const SIZES = {
  xl: "px-10 py-6 text-[13px] tablet:text-[15px] desktop:text-[17px]",
  sm: "px-6 py-[18px] text-[13px]",
  lg: "px-6 py-[18px] text-[13px] tablet:px-10 tablet:py-6 tablet:text-[15px] desktop:text-[17px]",
};

interface Look {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
}

const shape = ({ variant = "primary", size = "lg", className = "" }: Omit<Look, "children">) =>
  `group/button relative isolate inline-flex shrink-0 items-center justify-center overflow-hidden rounded-33 leading-[1.2] font-medium whitespace-nowrap disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant].base} ${SIZES[size]} ${className}`;

/** Al pasar el ratón sube un relleno redondeado y el texto se desliza con él. */
function Label({ variant = "primary", children }: Pick<Look, "variant" | "children">) {
  const move = "transition-transform duration-500 ease-slide";
  return (
    <>
      <span
        aria-hidden
        className={`absolute top-full left-1/2 -z-10 aspect-square w-[130%] -translate-x-1/2 rounded-[65px] group-hover/button:-translate-y-[62%] ${move} ${VARIANTS[variant].fill}`}
      />
      <span className="relative block overflow-hidden">
        <span className={`block group-hover/button:-translate-y-[30px] ${move}`}>{children}</span>
        <span
          aria-hidden
          className={`absolute inset-x-0 top-[30px] block group-hover/button:-translate-y-[30px] ${move} ${VARIANTS[variant].hover}`}
        >
          {children}
        </span>
      </span>
    </>
  );
}

export function ButtonLink({ variant, size, className, children, ...props }: Look & ComponentProps<typeof Link>) {
  return (
    <Link className={shape({ variant, size, className })} {...props}>
      <Label variant={variant}>{children}</Label>
    </Link>
  );
}

export function Button({ variant, size, className, children, ...props }: Look & ComponentProps<"button">) {
  return (
    <button type="button" className={shape({ variant, size, className })} {...props}>
      <Label variant={variant}>{children}</Label>
    </button>
  );
}

/** Botón de envío de los formularios, con indicador de carga. */
export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="type-label-small flex h-[55px] w-full shrink-0 items-center justify-center rounded-full bg-inverse-strong text-white transition-colors hover:bg-hover-dark disabled:bg-inverse-soft tablet:w-60"
    >
      {pending ? (
        <>
          <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          <span className="sr-only">Enviando</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Acción secundaria con aspecto de enlace. */
export function TextButton({ danger, className = "", ...props }: ComponentProps<"button"> & { danger?: boolean }) {
  return <button type="button" className={`${textLink} ${danger ? "text-error-text" : ""} ${className}`} {...props} />;
}

export const textLink = "type-label-small underline underline-offset-3 hover:no-underline";
