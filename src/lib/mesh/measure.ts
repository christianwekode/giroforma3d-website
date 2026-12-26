import type { Triangles } from "../slicer/types";

export interface ModelInfo {
  /** Ancho, fondo y alto en mm. */
  size: [number, number, number];
  /** mm³ */
  volume: number;
}

export function measure(triangles: Triangles): ModelInfo {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < triangles.length; i++) {
    const axis = i % 3;
    if (triangles[i] < min[axis]) min[axis] = triangles[i];
    if (triangles[i] > max[axis]) max[axis] = triangles[i];
  }
  let volume = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    // Respecto a una esquina del modelo, para no perder precisión si está lejos del origen.
    const [ax, ay, az] = [triangles[i] - min[0], triangles[i + 1] - min[1], triangles[i + 2] - min[2]];
    const [bx, by, bz] = [triangles[i + 3] - min[0], triangles[i + 4] - min[1], triangles[i + 5] - min[2]];
    const [cx, cy, cz] = [triangles[i + 6] - min[0], triangles[i + 7] - min[1], triangles[i + 8] - min[2]];
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], volume: Math.abs(volume) };
}

/** Si la pieza cabe en la impresora en alguna postura. */
export function fits(size: [number, number, number], buildVolume: [number, number, number]): boolean {
  const piece = [...size].sort((a, b) => a - b);
  const space = [...buildVolume].sort((a, b) => a - b);
  return piece.every((mm, i) => mm <= space[i] + 0.01);
}
