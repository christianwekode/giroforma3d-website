import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false, follow: false },
  // El enlace del pedido no debe llegar a otras webs, como la del transportista.
  referrer: "no-referrer",
};

export default function OrderLayout({ children }: { children: ReactNode }) {
  return (
    <div className="gutter pt-4 pb-16 tablet:pt-6 tablet:pb-20 desktop:pt-8 desktop:pb-30">{children}</div>
  );
}
