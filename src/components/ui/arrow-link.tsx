import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowIcon } from "./icons";

const shape = "group/arrow type-label relative inline-flex items-center gap-2.5 pb-3 text-ink";

function Content({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ArrowIcon className="transition-transform duration-400 ease-slide group-hover/arrow:translate-x-1" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-line-strong" />
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-inverse-strong transition-transform duration-400 ease-slide group-hover/arrow:scale-x-100"
      />
    </>
  );
}

/** Enlace con flecha y una línea que se dibuja al pasar el ratón. */
export function ArrowLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link className={shape} {...props}>
      <Content>{children}</Content>
    </Link>
  );
}

export function ArrowButton({ children, ...props }: ComponentProps<"button">) {
  return (
    <button type="button" className={shape} {...props}>
      <Content>{children}</Content>
    </button>
  );
}
