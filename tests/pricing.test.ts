import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildConfig, toPricing } from "@/lib/pricing/config";
import { calculateQuote, printSeconds } from "@/lib/pricing/quote";

const piece = { grams: 42, seconds: 2 * 3600 + 50 * 60 };

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

describe("precio", () => {
  it("suma material, impresión y preparación", () => {
    const quote = calculateQuote(piece, { material: "PLA", quantity: 2 }, toPricing(buildConfig({})));
    expect(quote).toMatchObject({ grams: 84, material: 3.36, printing: 8.5, setup: 3, total: 14.86, perUnit: 7.43 });
    expect(quote.deliveryDays).toBe(2);
  });

  it("cobra la preparación una vez por pedido", () => {
    const pricing = toPricing(buildConfig({}));
    const one = calculateQuote(piece, { material: "PLA", quantity: 1 }, pricing);
    const ten = calculateQuote(piece, { material: "PLA", quantity: 10 }, pricing);
    expect(ten.setup).toBe(one.setup);
    expect(ten.perUnit).toBeLessThan(one.perUnit);
  });

  it("cuenta la preparación de la impresora una vez por tanda", () => {
    const unit = { grams: 4, seconds: 500, preparation: { seconds: 440, perBed: 10 } };
    const seconds = (quantity: number) => printSeconds(unit, quantity);
    expect([1, 10, 11].map(seconds)).toEqual([940, 5440, 6380]);
    const quote = calculateQuote(unit, { material: "PLA", quantity: 10 }, toPricing(buildConfig({})));
    expect(quote).toMatchObject({ seconds: 5440, printing: 2.27 });
  });

  it("llega al pedido mínimo", () => {
    const quote = calculateQuote({ grams: 1, seconds: 60 }, { material: "PLA", quantity: 1 }, toPricing(buildConfig({ PEDIDO_MINIMO: "8" })));
    expect(quote.total).toBe(8);
    expect(quote.minimumExtra).toBeGreaterThan(0);
  });

  it("incluye el margen en las tarifas", () => {
    const pricing = toPricing(buildConfig({ MARGEN_PORCENTAJE: "50" }));
    expect(pricing.materials.PLA.perGram).toBeCloseTo(0.06);
    expect(pricing.perHour).toBeCloseTo(2.25);
    expect(pricing.setup).toBeCloseTo(4.5);
  });
});

describe("configuración", () => {
  it("usa las variables de entorno, también con coma decimal", () => {
    const config = buildConfig({ PRECIO_PLA_KG: "32,5", PRECIO_HORA: "2" });
    expect(config.materiales.PLA.precioKg).toBe(32.5);
    expect(config.precioHora).toBe(2);
    expect(config.materiales.PETG.precioKg).toBe(45);
  });

  it("da prioridad a Global Config sobre las variables de entorno", () => {
    const config = buildConfig({ PRECIO_HORA: "2", PRECIO_PLA_KG: "30" }, { precioHora: 3, materiales: { PETG: { precioKg: 50 } } });
    expect(config.precioHora).toBe(3);
    expect(config.materiales.PLA.precioKg).toBe(30);
    expect(config.materiales.PETG).toMatchObject({ precioKg: 50, densidad: 1.25 });
  });

  it("ignora los valores que no valen y sigue funcionando", () => {
    expect(buildConfig({ PRECIO_HORA: "gratis" }).precioHora).toBe(1.5);
    expect(buildConfig({ PRECIO_HORA: "-1" }).precioHora).toBe(1.5);
    expect(buildConfig({ PRECIO_HORA: "2" }, { precioHora: "caro" }).precioHora).toBe(2);
    expect(buildConfig({}, "texto").precioHora).toBe(1.5);
  });

  it("lamina en el navegador salvo que se pida el servidor", () => {
    expect(toPricing(buildConfig({})).serverSlicing).toBe(false);
    expect(toPricing(buildConfig({ LAMINADO: "local" })).serverSlicing).toBe(false);
    expect(toPricing(buildConfig({ LAMINADO: " Servidor " })).serverSlicing).toBe(true);
    expect(toPricing(buildConfig({ LAMINADO: "nube" })).serverSlicing).toBe(false);
    expect(toPricing(buildConfig({ LAMINADO: "servidor" }, { laminado: "local" })).serverSlicing).toBe(false);
  });
});
