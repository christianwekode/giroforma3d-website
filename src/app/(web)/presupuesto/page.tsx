import type { Metadata } from "next";
import { connection } from "next/server";
import { Calculator } from "@/components/quote/calculator";
import { Help, Tips } from "@/components/quote/help";
import { MaterialGuide } from "@/components/quote/material-guide";
import { loadPricing } from "@/lib/pricing/load";

export const metadata: Metadata = {
  title: "Calcula tu presupuesto",
  description: "Sube tu modelo en STL, OBJ, 3MF o STEP y verás al momento cuánto cuesta imprimirlo.",
};

/** Lo que puede tardar el laminado en el servidor, si está activado. */
export const maxDuration = 300;

export default async function QuotePage() {
  // Los precios se leen en cada visita, así los cambios se ven sin volver a desplegar.
  await connection();
  const pricing = await loadPricing();
  return (
    <div className="gutter flex flex-col gap-16 pt-4 pb-16 tablet:gap-20 tablet:pt-6 tablet:pb-20 desktop:gap-30 desktop:pt-8 desktop:pb-30">
      <Calculator pricing={pricing} />
      <MaterialGuide />
      <Tips />
      <Help />
    </div>
  );
}
