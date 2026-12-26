import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, buildConfig, toPricing } from "@/lib/pricing/config";
import { FINISHES, type FinishId } from "@/lib/options";
import { estimate } from "@/lib/slicer/estimate";
import { sliceLayers } from "@/lib/slicer/layers";
import type { PrinterProfile, Triangles } from "@/lib/slicer/types";
import { box, join } from "./shapes";

const pricing = toPricing(buildConfig({}));

function print(
  model: Triangles,
  { finish = "estandar" as FinishId, infill = 20, material = "PLA" as const, printer = {} as Partial<PrinterProfile> } = {},
) {
  const profile = FINISHES[finish].print;
  const machine = { ...pricing.printer, ...printer };
  return estimate(sliceLayers(model, profile, machine), infill, profile, machine, pricing.materials[material].profile);
}

/** Lo que calcula Bambu Studio para un cubo de 20 mm en la A1 mini: [minutos, gramos]. */
const BAMBU_CUBE: [FinishId, number, number, number][] = [
  ["estandar", 20, 12.1, 4.0],
  ["estandar", 80, 14.7, 8.6],
  ["estandar", 100, 15.6, 10.0],
  ["fino", 20, 19.1, 4.0],
  ["rapido", 20, 9.2, 4.1],
];

describe("laminador", () => {
  it.each(BAMBU_CUBE)("se parece a Bambu Studio: %s al %i %%", (finish, infill, minutes, grams) => {
    const result = print(box(20, 20, 20), { finish, infill });
    expect(result.seconds / 60 / minutes).toBeGreaterThan(0.85);
    expect(result.seconds / 60 / minutes).toBeLessThan(1.15);
    expect(result.grams / grams).toBeGreaterThan(0.95);
    expect(result.grams / grams).toBeLessThan(1.05);
  });

  it("macizo pesa lo que pesa su volumen", () => {
    const { profile } = pricing.materials.PLA;
    const solid = 30 * 30 * 30 * (profile.density / 1000) * profile.flowRatio;
    expect(print(box(30, 30, 30), { infill: 100 }).grams / solid).toBeCloseTo(1, 1);
  });

  it("tarda y pesa más cuanto más relleno lleva", () => {
    const layers = sliceLayers(box(40, 40, 40), FINISHES.estandar.print, pricing.printer);
    const results = [0, 20, 50, 80, 100].map((infill) =>
      estimate(layers, infill, FINISHES.estandar.print, pricing.printer, pricing.materials.PLA.profile),
    );
    for (let i = 1; i < results.length; i++) {
      expect(results[i].grams).toBeGreaterThan(results[i - 1].grams);
      expect(results[i].seconds).toBeGreaterThanOrEqual(results[i - 1].seconds);
    }
  });

  it("tarda más cuanto más fina es la capa", () => {
    const minutes = (["rapido", "estandar", "fino"] as const).map((finish) => print(box(40, 40, 20), { finish }).seconds);
    expect(minutes[1]).toBeGreaterThan(minutes[0]);
    expect(minutes[2]).toBeGreaterThan(minutes[1]);
  });

  it("añade soportes solo cuando algo queda en el aire", () => {
    const table = join(box(10, 10, 20, [15, 15, 0]), box(40, 40, 4, [0, 0, 20]));
    expect(print(box(20, 20, 20)).supportGrams).toBe(0);
    expect(print(table).supportGrams).toBeGreaterThan(3);
    const without = { ...pricing.printer.supports, enabled: false };
    expect(print(table, { printer: { supports: without } }).supportGrams).toBe(0);
  });

  it("no depende de dónde esté el modelo ni de la orientación de sus caras", () => {
    const reference = print(box(20, 20, 20));
    const moved = print(box(20, 20, 20, [300, -200, 50]));
    const reversed = box(20, 20, 20);
    for (let i = 0; i < reversed.length; i += 9) {
      const corner = reversed.slice(i, i + 3);
      reversed.copyWithin(i, i + 3, i + 6);
      reversed.set(corner, i + 3);
    }
    expect(moved.grams / reference.grams).toBeCloseTo(1, 1);
    expect(print(reversed).grams).toBeCloseTo(reference.grams, 2);
  });

  it("aplica el factor de tiempo de la configuración", () => {
    const slow = toPricing(buildConfig({}, { impresora: { factorTiempo: 2 } }));
    const base = print(box(20, 20, 20)).seconds;
    expect(print(box(20, 20, 20), { printer: slow.printer }).seconds / base).toBeCloseTo(2, 1);
    expect(DEFAULT_CONFIG.impresora.factorTiempo).toBe(1);
  });
});
