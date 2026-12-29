import { z } from "zod";
import { MATERIAL_IDS, type MaterialId } from "../options";
import type { MaterialProfile, PrinterProfile } from "../slicer/types";

/**
 * Valores por defecto de la configuración. Se pueden cambiar sin tocar el código,
 * con variables de entorno o con la clave `precios` de Vercel Global Config (ver README).
 */
export const DEFAULT_CONFIG = {
  /** Quién calcula el peso y el tiempo: "local", el navegador, o "servidor", el propio Bambu Studio. */
  laminado: "local",
  materiales: {
    PLA: { precioKg: 40, densidad: 1.26, caudalMaximo: 21, segundosMinimosPorCapa: 4, factorFlujo: 0.98 },
    PETG: { precioKg: 45, densidad: 1.25, caudalMaximo: 15, segundosMinimosPorCapa: 12, factorFlujo: 0.95 },
  },
  /** Euros por hora de impresión. */
  precioHora: 1.5,
  /** Euros por pedido: preparar el archivo, la máquina y el acabado. */
  preparacion: 3,
  /** Euros. Si el cálculo sale por debajo, se cobra esto. */
  pedidoMinimo: 0,
  /** Se suma a material, impresión y preparación. */
  margenPorcentaje: 0,
  plazo: {
    /** Días laborables que se suman siempre. */
    diasBase: 1,
    /** Horas de impresión que caben en un día. */
    horasPorDia: 10,
  },
  impresora: {
    /** Medidas máximas de una pieza, en mm. */
    volumenMm: [256, 256, 256],
    /** Multiplica el tiempo calculado: 1.1 si tu máquina tarda un 10 % más. */
    factorTiempo: 1,
    /** Cuenta el material y el tiempo de los soportes. */
    soportes: true,
  },
};

const positive = z.number().positive();
const amount = z.number().min(0);
const material = z.object({
  precioKg: amount,
  densidad: positive,
  caudalMaximo: positive,
  segundosMinimosPorCapa: amount,
  factorFlujo: positive,
});

const configSchema = z.object({
  laminado: z.enum(["local", "servidor"]),
  materiales: z.object({ PLA: material, PETG: material }),
  precioHora: amount,
  preparacion: amount,
  pedidoMinimo: amount,
  margenPorcentaje: amount,
  plazo: z.object({ diasBase: z.number().int().min(0), horasPorDia: positive }),
  impresora: z.object({
    volumenMm: z.tuple([positive, positive, positive]),
    factorTiempo: positive,
    soportes: z.boolean(),
  }),
});

export type Config = z.infer<typeof configSchema>;

const ENV_KEYS: Record<string, string[]> = {
  PRECIO_PLA_KG: ["materiales", "PLA", "precioKg"],
  PRECIO_PETG_KG: ["materiales", "PETG", "precioKg"],
  PRECIO_HORA: ["precioHora"],
  PRECIO_PREPARACION: ["preparacion"],
  PEDIDO_MINIMO: ["pedidoMinimo"],
  MARGEN_PORCENTAJE: ["margenPorcentaje"],
  PLAZO_DIAS_BASE: ["plazo", "diasBase"],
  PLAZO_HORAS_POR_DIA: ["plazo", "horasPorDia"],
  FACTOR_TIEMPO: ["impresora", "factorTiempo"],
};

/** Une los valores por defecto, las variables de entorno y la configuración remota, por ese orden. */
export function buildConfig(env: Record<string, string | undefined>, remote?: unknown): Config {
  const layers = [fromEnv(env), remote];
  let config: Config = configSchema.parse(DEFAULT_CONFIG);
  for (const layer of layers) {
    if (layer === undefined || layer === null) continue;
    const parsed = configSchema.safeParse(merge(config, layer));
    // Un valor mal escrito no puede dejar la calculadora sin precios.
    if (parsed.success) config = parsed.data;
    else console.error("Configuración de precios no válida, se ignora:", z.prettifyError(parsed.error));
  }
  return config;
}

function fromEnv(env: Record<string, string | undefined>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, path] of Object.entries(ENV_KEYS)) {
    const text = env[name]?.trim();
    if (!text) continue;
    const value = Number(text.replace(",", "."));
    if (!Number.isFinite(value) || value < 0) {
      console.error(`La variable ${name} no es un número válido ("${text}"), se ignora.`);
      continue;
    }
    let target = out;
    for (const key of path.slice(0, -1)) target = (target[key] ??= {}) as Record<string, unknown>;
    target[path[path.length - 1]] = value;
  }
  const slicing = env.LAMINADO?.trim().toLowerCase();
  if (slicing === "local" || slicing === "servidor") out.laminado = slicing;
  else if (slicing) console.error(`LAMINADO solo puede ser "local" o "servidor", no "${slicing}". Se ignora.`);
  return out;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function merge(base: unknown, extra: unknown): unknown {
  if (!isObject(base) || !isObject(extra)) return extra;
  const out = { ...base };
  for (const [key, value] of Object.entries(extra)) out[key] = key in base ? merge(base[key], value) : value;
  return out;
}

/** Lo que necesita el navegador para calcular. Las tarifas ya llevan el margen incluido. */
export interface Pricing {
  /** Si es `true`, el peso y el tiempo se piden al servidor. */
  serverSlicing: boolean;
  materials: Record<MaterialId, { perGram: number; profile: MaterialProfile }>;
  perHour: number;
  setup: number;
  minimum: number;
  delivery: { baseDays: number; hoursPerDay: number };
  printer: PrinterProfile;
  buildVolume: [number, number, number];
}

export function toPricing(config: Config): Pricing {
  const margin = 1 + config.margenPorcentaje / 100;
  const materials = Object.fromEntries(
    MATERIAL_IDS.map((id) => {
      const material = config.materiales[id];
      const profile: MaterialProfile = {
        density: material.densidad,
        maxFlow: material.caudalMaximo,
        minLayerSeconds: material.segundosMinimosPorCapa,
        flowRatio: material.factorFlujo,
      };
      return [id, { perGram: (material.precioKg / 1000) * margin, profile }];
    }),
  ) as Pricing["materials"];
  return {
    serverSlicing: config.laminado === "servidor",
    materials,
    perHour: config.precioHora * margin,
    setup: config.preparacion * margin,
    minimum: config.pedidoMinimo,
    delivery: { baseDays: config.plazo.diasBase, hoursPerDay: config.plazo.horasPorDia },
    printer: {
      ...P2S,
      timeFactor: config.impresora.factorTiempo,
      supports: { ...P2S.supports, enabled: config.impresora.soportes },
    },
    buildVolume: config.impresora.volumenMm,
  };
}

/** Bambu Lab P2S con boquilla de 0,4 mm, ajustada comparando con lo que calcula Bambu Studio. */
export const P2S: PrinterProfile = {
  nozzle: 0.4,
  firstLayerHeight: 0.2,
  walls: 2,
  outerWallWidth: 0.42,
  lineWidth: 0.45,
  firstLayerAcceleration: 500,
  jerk: 9,
  firstLayerSpeed: 50,
  firstLayerInfillSpeed: 105,
  travelSpeed: 1000,
  travelAcceleration: 10_000,
  retractionSeconds: 0.155,
  startSeconds: 10,
  startGrams: 0.15,
  bridgeSpeed: 50,
  overhangSpeeds: [50, 30, 10],
  supports: { enabled: true, speed: 150 },
  timeFactor: 1,
};
