import type { Triangles } from "../slicer/types";

/** Ancho, fondo y alto en mm. */
export type Size = [number, number, number];

export interface Bounds {
  min: Size;
  size: Size;
}

export interface ModelInfo {
  /** Medidas de la pieza o, si hay varias, de la más grande. */
  size: Size;
  /** mm³ de todas las piezas. */
  volume: number;
  /** Piezas sueltas que trae el archivo. */
  pieces: number;
}

export function boundsOf(triangles: Triangles): Bounds {
  const min: Size = [Infinity, Infinity, Infinity];
  const max: Size = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < triangles.length; i++) {
    const axis = i % 3;
    if (triangles[i] < min[axis]) min[axis] = triangles[i];
    if (triangles[i] > max[axis]) max[axis] = triangles[i];
  }
  return { min, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

export function volumeOf(triangles: Triangles): number {
  // Respecto a una esquina del modelo, para no perder precisión si está lejos del origen.
  const [x, y, z] = triangles;
  let volume = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    const [ax, ay, az] = [triangles[i] - x, triangles[i + 1] - y, triangles[i + 2] - z];
    const [bx, by, bz] = [triangles[i + 3] - x, triangles[i + 4] - y, triangles[i + 5] - z];
    const [cx, cy, cz] = [triangles[i + 6] - x, triangles[i + 7] - y, triangles[i + 8] - z];
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return Math.abs(volume);
}

/** Si la pieza cabe en la impresora en alguna postura. */
export function fits(size: Size, buildVolume: Size): boolean {
  const piece = [...size].sort((a, b) => a - b);
  const space = [...buildVolume].sort((a, b) => a - b);
  return piece.every((mm, i) => mm <= space[i] + 0.01);
}
