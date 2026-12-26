import type { Metadata } from "next";
import { Article } from "@/components/site/article";

export const metadata: Metadata = { title: "Cookies", robots: { index: false } };

export default function CookiesPage() {
  return (
    <Article title="Cookies">
      <p>Esta web no usa cookies propias ni de terceros, ni herramientas de seguimiento.</p>
    </Article>
  );
}
