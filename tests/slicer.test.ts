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

/** Lo que calcula Bambu Studio para un cubo de 20 mm en la P2S: [minutos, gramos]. */
const BAMBU_CUBE: [FinishId, number, number, number][] = [
  ["estandar", 20, 8.8, 4.04],
  ["estandar", 80, 11.2, 8.57],
  ["estandar", 100, 12.0, 9.99],
  ["fino", 20, 14.6, 3.84],
  ["rapido", 20, 7.6, 4.13],
];

describe("laminador", () => {
  it.each(BAMBU_CUBE)("se parece a Bambu Studio: %s al %i %%", (finish, infill, minutes, grams) => {
    const result = print(box(20, 20, 20), { finish, infill });
    expect(result.seconds / 60 / minutes).toBeGreaterThan(0.85);
    expect(result.seconds / 60 / minutes).toBeLessThan(1.15);
    expect(result.grams / grams).toBeGreaterThan(0.95);
    expect(result.grams / grams).toBeLessThan(1.06);
  });

  it("macizo pesa lo que pesa su volumen", () => {
    const { profile } = pricing.materials.PLA;
    const solid = 30 * 30 * 30 * (profile.density / 1000) * profile.flowRatio;
    expect(print(box(30, 30, 30), { infill: 100 }).grams / solid).toBeCloseTo(1, 1);
  });

  it.each(["grid", "gyroid"] as const)("pesa más cuanto más relleno lleva: %s", (infillPattern) => {
    const profile = { ...FINISHES.fino.print, infillPattern };
    const layers = sliceLayers(box(40, 40, 40), profile, pricing.printer);
    const results = [0, 3, 10, 20, 35, 50, 65, 80, 94, 100].map((infill) =>
      estimate(layers, infill, profile, pricing.printer, pricing.materials.PLA.profile),
    );
    for (let i = 1; i < results.length; i++) {
      expect(results[i].grams).toBeGreaterThan(results[i - 1].grams);
      // Macizo se imprime en líneas rectas, más rápidas que las ondas del giroide.
      if (i < results.length - 1) expect(results[i].seconds).toBeGreaterThanOrEqual(results[i - 1].seconds);
    }
  });

  it("tarda más cuanto más fina es la capa", () => {
    const minutes = (["rapido", "estandar", "fino"] as const).map((finish) => print(box(40, 40, 20), { finish }).seconds);
    expect(minutes[1]).toBeGreaterThan(minutes[0]);
    expect(minutes[2]).toBeGreaterThan(minutes[1]);
  });

  /** Con los minutos y los gramos que da Bambu Studio 2.09 en Estándar al 20 %. */
  it.each([
    [
      "una mesa alta, con las ramas hasta la base",
      join(
        ...[-50, 42].flatMap((x) => [-35, 27].map((y) => box(8, 8, 70, [x, y, 0]))),
        box(100, 70, 6.1, [-50, -35, 69.9]),
      ),
      186,
      62.8,
    ],
    [
      "un cajón cerrado, con las ramas apoyadas dentro",
      join(
        box(60, 60, 3, [-30, -30, 0]),
        box(60, 4, 37.1, [-30, -30, 2.9]),
        box(60, 4, 37.1, [-30, 26, 2.9]),
        box(4, 60, 37.1, [-30, -30, 2.9]),
        box(4, 60, 37.1, [26, -30, 2.9]),
        box(60, 60, 3.1, [-30, -30, 39.9]),
      ),
      94,
      48.4,
    ],
  ])("calcula los soportes en árbol de %s", (_, model, minutes, grams) => {
    const result = print(model);
    expect(result.seconds / 60 / minutes).toBeGreaterThan(0.85);
    expect(result.seconds / 60 / minutes).toBeLessThan(1.15);
    expect(result.grams / grams).toBeGreaterThan(0.92);
    expect(result.grams / grams).toBeLessThan(1.08);
  });

  it("añade soportes solo cuando algo queda en el aire", () => {
    const table = join(box(10, 10, 20, [15, 15, 0]), box(40, 40, 4, [0, 0, 20]));
    expect(print(box(20, 20, 20)).supportGrams).toBe(0);
    expect(print(table).supportGrams).toBeGreaterThan(3);
    // En los puentes, Bambu Studio pone 0,23 g si son de 8 mm y 0,92 g si son de 30 mm.
    const gate = (gap: number) =>
      join(box(10, 10, 20), box(10, 10, 20, [10 + gap, 0, 0]), box(20 + gap, 10, 4, [0, 0, 20]));
    expect(print(gate(8)).supportGrams).toBeGreaterThan(0.15);
    expect(print(gate(8)).supportGrams).toBeLessThan(0.35);
    expect(print(gate(30)).supportGrams).toBeGreaterThan(0.7);
    expect(print(gate(30)).supportGrams).toBeLessThan(1.2);
    const without = { ...pricing.printer.supports, enabled: false };
    expect(print(table, { printer: { supports: without } }).supportGrams).toBe(0);
  });

  it("no sujeta los salientes diminutos", () => {
    const ledge = (size: number) => join(box(20, 20, 30), box(size + 1, size, size, [19, 5, 15]));
    expect(print(ledge(1.5)).supportGrams).toBe(0);
    expect(print(ledge(8)).supportGrams).toBeGreaterThan(0.1);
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
