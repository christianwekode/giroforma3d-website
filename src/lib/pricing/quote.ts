import type { PrintOptions } from "../options";
import type { SliceEstimate } from "../slicer/types";
import type { Pricing } from "./config";

export interface Quote {
  /** Totales del pedido, con todas las piezas. */
  grams: number;
  seconds: number;
  /** Euros. */
  material: number;
  printing: number;
  setup: number;
  /** Lo que falta para llegar al pedido mínimo. */
  minimumExtra: number;
  total: number;
  perPiece: number;
  deliveryDays: number;
}

const cents = (euros: number) => Math.round(euros * 100) / 100;

export function calculateQuote(
  piece: Pick<SliceEstimate, "grams" | "seconds">,
  options: Pick<PrintOptions, "material" | "quantity">,
  pricing: Pricing,
): Quote {
  const grams = piece.grams * options.quantity;
  const seconds = piece.seconds * options.quantity;
  const hours = seconds / 3600;
  const material = cents(grams * pricing.materials[options.material].perGram);
  const printing = cents(hours * pricing.perHour);
  const setup = cents(pricing.setup);
  const minimumExtra = cents(Math.max(0, pricing.minimum - material - printing - setup));
  const total = cents(material + printing + setup + minimumExtra);
  return {
    grams,
    seconds,
    material,
    printing,
    setup,
    minimumExtra,
    total,
    perPiece: cents(total / options.quantity),
    deliveryDays: Math.max(1, pricing.delivery.baseDays + Math.ceil(hours / pricing.delivery.hoursPerDay)),
  };
}
