import type { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";

/** Cabecera y pie de las páginas públicas. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1 overflow-x-clip">{children}</main>
      <Footer />
    </>
  );
}
