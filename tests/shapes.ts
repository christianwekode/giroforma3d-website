import type { Triangles } from "@/lib/slicer/types";

/** Caja maciza apoyada en el origen. */
export function box(width: number, depth: number, height: number, [x, y, z] = [0, 0, 0]): Triangles {
  const corner = (i: number) => [x + (i & 1 ? width : 0), y + (i & 2 ? depth : 0), z + (i & 4 ? height : 0)];
  const quads = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ];
  return new Float32Array(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap(corner)));
}

export const join = (...parts: Triangles[]): Triangles => new Float32Array(parts.flatMap((part) => [...part]));
