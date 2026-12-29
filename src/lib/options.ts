import type { PrintProfile } from "./slicer/types";

/** Opciones que se pueden elegir en la calculadora. */

export const MATERIAL_IDS = ["PLA", "PETG"] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];

export const MATERIALS: Record<MaterialId, { summary: string; use: string; levels: Level[] }> = {
  PLA: {
    summary: "Buen detalle. Para decoración, figuras y prototipos.",
    use: "Decoración, figuras y prototipos",
    levels: [
      { name: "Resistencia", value: 2, label: "Media" },
      { name: "Detalle", value: 3, label: "Alto" },
      { name: "Aguante al calor", value: 1, label: "Bajo" },
      { name: "Flexibilidad", value: 1, label: "Baja" },
    ],
  },
  PETG: {
    summary: "Más resistente. Para piezas de uso diario.",
    use: "Piezas de uso diario",
    levels: [
      { name: "Resistencia", value: 3, label: "Alta" },
      { name: "Detalle", value: 2, label: "Medio" },
      { name: "Aguante al calor", value: 2, label: "Medio" },
      { name: "Flexibilidad", value: 2, label: "Media" },
    ],
  },
};

export interface Level {
  name: string;
  value: 1 | 2 | 3;
  label: string;
}

export const COLORS = [
  { id: "naranja", name: "Naranja", hex: "#f57c14" },
  { id: "negro", name: "Negro", hex: "#1d1d1f" },
  { id: "blanco", name: "Blanco", hex: "#ffffff" },
  { id: "gris", name: "Gris", hex: "#8e9196" },
  { id: "rojo", name: "Rojo", hex: "#d92b2b" },
  { id: "amarillo", name: "Amarillo", hex: "#e3ae22" },
  { id: "verde", name: "Verde", hex: "#0f7a5c" },
  { id: "azul", name: "Azul", hex: "#1f6fe0" },
  { id: "rosa", name: "Rosa", hex: "#c43a8e" },
  { id: "terracota", name: "Terracota", hex: "#c4683d" },
] as const;
export type ColorId = (typeof COLORS)[number]["id"];
export const COLOR_IDS = COLORS.map((color) => color.id) as [ColorId, ...ColorId[]];
export const colorOf = (id: ColorId) => COLORS.find((color) => color.id === id)!;

export const FINISH_IDS = ["rapido", "estandar", "fino"] as const;
export type FinishId = (typeof FINISH_IDS)[number];

/**
 * Perfiles de Bambu Studio para la P2S con boquilla de 0,4 mm: 0,24 y 0,20 Standard y 0,12 High Quality.
 * El de 0,12 trae relleno giroide, pero se imprime con rejilla: con mucho relleno tarda hasta tres veces menos.
 */
export const FINISHES: Record<FinishId, { name: string; print: PrintProfile }> = {
  rapido: {
    name: "Rápido",
    print: {
      layerHeight: 0.24,
      topLayers: 5,
      bottomLayers: 3,
      acceleration: 10_000,
      outerWallAcceleration: 5000,
      infillPattern: "grid",
      supportAngle: 35,
      speeds: { outerWall: 200, innerWall: 230, sparseInfill: 270, solidInfill: 250 },
    },
  },
  estandar: {
    name: "Estándar",
    print: {
      layerHeight: 0.2,
      topLayers: 5,
      bottomLayers: 3,
      acceleration: 10_000,
      outerWallAcceleration: 6000,
      infillPattern: "grid",
      supportAngle: 30,
      speeds: { outerWall: 200, innerWall: 300, sparseInfill: 270, solidInfill: 250 },
    },
  },
  fino: {
    name: "Fino",
    print: {
      layerHeight: 0.12,
      topLayers: 5,
      bottomLayers: 5,
      acceleration: 4000,
      outerWallAcceleration: 2000,
      infillPattern: "grid",
      supportAngle: 20,
      speeds: { outerWall: 60, innerWall: 150, sparseInfill: 180, solidInfill: 180 },
    },
  },
};

export const INFILL_PRESETS = [
  { value: 20, name: "Decoración" },
  { value: 50, name: "Uso normal" },
  { value: 80, name: "Resistente" },
  { value: 100, name: "Macizo" },
];

export const MAX_QUANTITY = 999;

export interface PrintOptions {
  material: MaterialId;
  color: ColorId;
  finish: FinishId;
  infill: number;
  quantity: number;
}

export const DEFAULT_OPTIONS: PrintOptions = {
  material: "PLA",
  color: "naranja",
  finish: "estandar",
  infill: 20,
  quantity: 1,
};

/** Espacio que no se parte al final de la línea. */
const NBSP = "\u00a0";

/** "PLA naranja, acabado estándar, relleno 20 %" */
export function describeOptions({ material, color, finish, infill }: PrintOptions): string {
  return `${material} ${colorOf(color).name.toLowerCase()}, acabado ${FINISHES[finish].name.toLowerCase()}, relleno${NBSP}${infill}${NBSP}%`;
}

const plural = (word: string, count: number) => (count === 1 ? word : `${word}s`);

/** Lo que se encarga: una pieza o, si el archivo trae varias, un juego. */
export const unitOf = (piecesInFile: number) => (piecesInFile > 1 ? "juego" : "pieza");

/** "2 piezas" o "2 juegos de 6 piezas" */
export function describeQuantity(quantity: number, piecesInFile: number): string {
  const text = `${quantity} ${unitName(piecesInFile, quantity)}`;
  return piecesInFile > 1 ? `${text} de ${piecesInFile} piezas` : text;
}

export const unitName = (piecesInFile: number, quantity: number) => plural(unitOf(piecesInFile), quantity);
