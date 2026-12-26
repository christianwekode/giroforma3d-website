import { formatOf } from "../files";
import type { Triangles } from "../slicer/types";
import { measure, type ModelInfo } from "./measure";
import { parseObj } from "./obj";
import { parseStep } from "./step";
import { parseStl } from "./stl";
import { parse3mf } from "./threemf";

/** Lee el archivo según su extensión. Lanza un error si no contiene un modelo que se pueda imprimir. */
export async function readModel(
  name: string,
  buffer: ArrayBuffer,
  stepWasmUrl?: string,
): Promise<{ triangles: Triangles; info: ModelInfo }> {
  const triangles = dropBroken(await parse(name, buffer, stepWasmUrl));
  const info = measure(triangles);
  if (triangles.length < 4 * 9 || info.size.some((mm) => mm <= 0)) throw new Error("El modelo no tiene volumen");
  return { triangles, info };
}

function parse(name: string, buffer: ArrayBuffer, stepWasmUrl?: string): Triangles | Promise<Triangles> {
  switch (formatOf(name)) {
    case "stl":
      return parseStl(buffer);
    case "obj":
      return parseObj(buffer);
    case "3mf":
      return parse3mf(buffer);
    case "step":
      return parseStep(buffer, stepWasmUrl);
    default:
      throw new Error("Formato no admitido");
  }
}

/** Quita los triángulos con coordenadas que no son números. */
function dropBroken(triangles: Triangles): Triangles {
  if (triangles.every(Number.isFinite)) return triangles;
  const out: number[] = [];
  for (let i = 0; i < triangles.length; i += 9) {
    const face = triangles.subarray(i, i + 9);
    if (face.every(Number.isFinite)) out.push(...face);
  }
  return new Float32Array(out);
}
