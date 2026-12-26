"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { NAV_LINKS, QUOTE_PATH, SITE } from "@/lib/site";

export function Header() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="gutter relative z-20 bg-page">
      <div className="flex h-20 items-center justify-between tablet:h-24 desktop:h-32">
        <Link href="/" onClick={close} className="text-[24px] leading-[1.2] font-medium">
          {SITE.name}
        </Link>
        <div className="flex items-center gap-5">
          <nav aria-label="Principal" className="hidden gap-1 desktop:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full p-2.5 font-nav text-[16px] leading-4 font-medium text-nav transition-colors hover:bg-pill"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="hidden tablet:block">
            <ButtonLink href={QUOTE_PATH} size="sm">
              Calcular presupuesto
            </ButtonLink>
          </div>
          <button
            type="button"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen(!open)}
            className="-m-3 flex h-11 w-12 flex-col justify-center gap-2 p-3 desktop:hidden"
          >
            {[open && "translate-y-2.5 rotate-45", open && "opacity-0", open && "-translate-y-2.5 -rotate-45"].map(
              (position, line) => (
                <span key={line} className={`h-0.5 w-6 shrink-0 bg-field transition duration-300 ease-slide ${position || ""}`} />
              ),
            )}
          </button>
        </div>
      </div>
      <div
        id={menuId}
        inert={!open}
        className={`gutter absolute inset-x-0 top-full grid bg-page transition-[grid-template-rows,box-shadow] duration-300 ease-slide desktop:hidden ${open ? "grid-rows-[1fr] shadow-float" : "grid-rows-[0fr]"}`}
      >
        <nav aria-label="Menú" className="flex flex-col gap-5 overflow-hidden">
          {NAV_LINKS.map((link, index) => (
            <Link key={link.href} href={link.href} onClick={close} className={`type-label py-1 ${index ? "" : "mt-4"}`}>
              {link.label}
            </Link>
          ))}
          <ButtonLink href={QUOTE_PATH} size="sm" onClick={close} className="mb-6 w-full tablet:hidden">
            Calcular presupuesto
          </ButtonLink>
          <span className="hidden h-2 tablet:block" />
        </nav>
      </div>
    </header>
  );
}
