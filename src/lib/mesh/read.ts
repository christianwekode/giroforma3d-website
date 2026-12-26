import { formatOf } from "../files";
import type { Triangles } from "../slicer/types";
import { boundsOf } from "./measure";
import { parseObj } from "./obj";
import { splitPieces } from "./pieces";
import { parseStep } from "./step";
import { parseStl } from "./stl";
import { parse3mf } from "./threemf";

/** Lee las piezas del archivo según su extensión. Lanza un error si no hay ninguna que se pueda imprimir. */
export async function readPieces(name: string, buffer: ArrayBuffer, stepWasmUrl?: string): Promise<Triangles[]> {
  const objects = await parse(name, buffer, stepWasmUrl);
  const pieces = objects
    .flatMap((object) => splitPieces(dropBroken(object)))
    .filter((piece) => piece.length >= 4 * 9 && boundsOf(piece).size.every((mm) => mm > 0));
  if (!pieces.length) throw new Error("El modelo no tiene volumen");
  return pieces;
}

async function parse(name: string, buffer: ArrayBuffer, stepWasmUrl?: string): Promise<Triangles[]> {
  switch (formatOf(name)) {
    case "stl":
      return [parseStl(buffer)];
    case "obj":
      return [parseObj(buffer)];
    case "3mf":
      return parse3mf(buffer);
    case "step":
      return [await parseStep(buffer, stepWasmUrl)];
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
