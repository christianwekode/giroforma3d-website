import { FINISHES, type FinishId, type MaterialId } from "../options";
import type { Triangles } from "../slicer/types";
import profiles from "./profiles.json";

/** Prepara lo que necesita Bambu Studio para laminar y lee lo que responde. */

export interface SliceOptions {
  material: MaterialId;
  finish: FinishId;
  infill: number;
}

/** Archivos de una tanda, por nombre. */
export type JobFiles = Record<string, Buffer>;

export const RESULT_FILE = "result.json";

/** Se ejecuta dentro de la carpeta con los archivos de la tanda. */
export const JOB_ARGS = [
  ...["--load-settings", "process.json;machine.json"],
  ...["--load-filaments", "filament.json"],
  ...["--curr-bed-type", "Textured PEI Plate"],
  // Las piezas ya van colocadas. Con la colocación automática no admite las que ocupan casi toda la base.
  ...["--arrange", "0"],
  ...["--slice", "0"],
  ...["--outputdir", "."],
  "model.stl",
];

/** Los perfiles oficiales con lo que ha elegido el cliente. */
export function jobSettings({ material, finish, infill }: SliceOptions, supports: boolean) {
  return {
    machine: profiles.machine,
    filament: profiles.filament[material],
    process: {
      ...profiles.process[finish],
      sparse_infill_density: `${infill}%`,
      // Bambu Studio no admite rejilla ni giroide al 100 %. Al elegirlo en el programa cambia a zig-zag.
      sparse_infill_pattern: infill === 100 ? "zig-zag" : FINISHES[finish].print.infillPattern,
      enable_support: supports ? "1" : "0",
    },
  };
}

export function jobFiles(bed: Triangles, settings: ReturnType<typeof jobSettings>): JobFiles {
  const json = (value: unknown) => Buffer.from(JSON.stringify(value));
  const { printable_area: area } = settings.machine;
  const [width, depth] = area[2].split("x").map(Number);
  return {
    "model.stl": writeStl(bed, [width / 2, depth / 2]),
    "machine.json": json(settings.machine),
    "process.json": json(settings.process),
    "filament.json": json(settings.filament),
  };
}

/** STL binario con el modelo centrado en `center` y apoyado en la base. */
export function writeStl(triangles: Triangles, center: [number, number]): Buffer {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < triangles.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], triangles[i]);
    max[axis] = Math.max(max[axis], triangles[i]);
  }
  const shift = [center[0] - (min[0] + max[0]) / 2, center[1] - (min[1] + max[1]) / 2, -min[2]];

  const count = triangles.length / 9;
  const stl = Buffer.alloc(84 + count * 50);
  stl.writeUInt32LE(count, 80);
  for (let face = 0; face < count; face++) {
    const at = 84 + face * 50;
    // La normal no se usa, pero con -0 hay siempre un byte alto cerca del principio. Sin él, Bambu Studio
    // toma por texto los STL de medidas redondas y no los abre.
    for (let axis = 0; axis < 3; axis++) stl.writeFloatLE(-0, at + axis * 4);
    for (let i = 0; i < 9; i++) stl.writeFloatLE(triangles[face * 9 + i] + shift[i % 3], at + 12 + i * 4);
  }
  return stl;
}

interface EngineResult {
  return_code: number;
  error_string?: string;
  sliced_plates?: {
    /** Segundos imprimiendo, y segundos contando también lo que tarda la impresora en prepararse. */
    main_predication: number;
    total_predication: number;
    filaments: { main_used_g: number; total_used_g: number }[];
  }[];
}

/** Lo que ha calculado para una tanda. `seconds + preparationSeconds` es el tiempo total que enseña el programa. */
export interface BedResult {
  grams: number;
  supportGrams: number;
  seconds: number;
  preparationSeconds: number;
}

export function readResult(content: Buffer | undefined): BedResult {
  if (!content) throw new Error("Bambu Studio no ha terminado de laminar");
  const result: EngineResult = JSON.parse(content.toString("utf8"));
  if (result.return_code !== 0 || !result.sliced_plates?.length)
    throw new Error(`Bambu Studio no ha podido laminar: ${result.error_string} (${result.return_code})`);
  const total: BedResult = { grams: 0, supportGrams: 0, seconds: 0, preparationSeconds: 0 };
  for (const plate of result.sliced_plates) {
    total.seconds += plate.main_predication;
    total.preparationSeconds += Math.max(0, plate.total_predication - plate.main_predication);
    // La versión 2.09 no separa los soportes en este resumen: van dentro del peso total.
    for (const { main_used_g: model, total_used_g: all } of plate.filaments) {
      total.grams += all;
      total.supportGrams += Math.max(0, all - model);
    }
  }
  if (!(total.seconds > 0 && total.grams > 0)) throw new Error("Bambu Studio ha devuelto un resultado vacío");
  return total;
}
