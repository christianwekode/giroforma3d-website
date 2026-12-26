import type { Triangles } from "../slicer/types";
import { boundsOf } from "./measure";

/** Precisión con la que se buscan huecos entre piezas, en mm. */
const CELL = 0.25;
const MAX_CELLS = 100_000;
/** Restos de malla más pequeños que esto no se pueden imprimir. */
const DUST = 0.4;

/**
 * Separa las piezas que, vistas desde arriba, tienen un hueco entre ellas.
 * Si hay hueco no se tocan, así que se pueden colocar por separado.
 */
export function splitPieces(triangles: Triangles): Triangles[] {
  const count = triangles.length / 9;
  const spans = [0, 1].map((axis) => {
    const low = new Float32Array(count);
    const high = new Float32Array(count);
    for (let face = 0; face < count; face++) {
      const [a, b, c] = [triangles[face * 9 + axis], triangles[face * 9 + 3 + axis], triangles[face * 9 + 6 + axis]];
      low[face] = Math.min(a, b, c);
      high[face] = Math.max(a, b, c);
    }
    return { low, high };
  });

  const pieces: Uint32Array[] = [];
  const pending: { faces: Uint32Array; axis: number; tried: boolean }[] = [
    { faces: Uint32Array.from({ length: count }, (_, i) => i), axis: 0, tried: false },
  ];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { faces, axis, tried } = next;
    const groups = cut(faces, spans[axis]);
    if (groups.length === 1 && tried) pieces.push(faces);
    else for (const group of groups) pending.push({ faces: group, axis: 1 - axis, tried: groups.length === 1 });
  }
  return pieces.length === 1 ? [triangles] : dropDust(pieces.map((faces) => pick(triangles, faces)));
}

/** Reparte los triángulos en grupos que no se solapan en un eje. */
function cut(faces: Uint32Array, { low, high }: { low: Float32Array; high: Float32Array }): Uint32Array[] {
  let start = Infinity;
  let end = -Infinity;
  for (const face of faces) {
    if (low[face] < start) start = low[face];
    if (high[face] > end) end = high[face];
  }
  if (!faces.length) return [faces];
  const cell = Math.max(CELL, (end - start) / MAX_CELLS);
  const cellOf = (value: number) => Math.floor((value - start) / cell);
  const cells = cellOf(end) + 1;
  const changes = new Int32Array(cells + 1);
  for (const face of faces) {
    changes[cellOf(low[face])]++;
    changes[cellOf(high[face]) + 1]--;
  }
  const groupOf = new Uint32Array(cells);
  let covering = 0;
  let groups = 0;
  for (let i = 0; i < cells; i++) {
    if (covering === 0 && changes[i] > 0) groups++;
    covering += changes[i];
    groupOf[i] = groups - 1;
  }
  if (groups === 1) return [faces];

  const sizes = new Uint32Array(groups);
  for (const face of faces) sizes[groupOf[cellOf(low[face])]]++;
  const out = Array.from(sizes, (size) => new Uint32Array(size));
  const filled = new Uint32Array(groups);
  for (const face of faces) {
    const group = groupOf[cellOf(low[face])];
    out[group][filled[group]++] = face;
  }
  return out;
}

function pick(triangles: Triangles, faces: Uint32Array): Triangles {
  const out = new Float32Array(faces.length * 9);
  faces.forEach((face, i) => out.set(triangles.subarray(face * 9, face * 9 + 9), i * 9));
  return out;
}

function dropDust(pieces: Triangles[]): Triangles[] {
  const lengths = pieces.map((piece) => Math.max(...boundsOf(piece).size));
  const limit = Math.min(DUST, Math.max(...lengths) / 100);
  return pieces.filter((_, i) => lengths[i] >= limit);
}
