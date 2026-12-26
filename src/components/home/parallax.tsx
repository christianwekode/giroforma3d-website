"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Publica en `--scroll` los píxeles recorridos, para que cada hijo se mueva a su ritmo. */
export function Parallax({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      // Al salir de pantalla ya no hace falta seguir moviendo nada.
      const limit = element.offsetTop + element.offsetHeight;
      element.style.setProperty("--scroll", String(Math.min(window.scrollY, limit)));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={ref} className={className}>
      {children}
    </section>
  );
}
