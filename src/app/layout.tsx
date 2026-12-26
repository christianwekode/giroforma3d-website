import type { Metadata } from "next";
import { Albert_Sans, Inter } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { Toaster } from "@/components/ui/toast";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const albert = Albert_Sans({ subsets: ["latin"], variable: "--font-albert" });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: impresión 3D a partir de tu archivo`, template: `%s | ${SITE.name}` },
  description: "Sube tu archivo 3D, calcula el precio aproximado en segundos y te lo imprimimos en PLA o PETG.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${albert.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <Header />
        <main className="flex-1 overflow-x-clip">{children}</main>
        <Footer />
        <Toaster />
      </body>
    </html>
  );
}
