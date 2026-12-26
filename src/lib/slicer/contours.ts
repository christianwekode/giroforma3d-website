import { SCALE, clean, union, type Path, type Paths } from "./geometry";
import type { Triangles } from "./types";

const WELD = 1e4;

interface Mesh {
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  /** Tres índices de vértice por triángulo. */
  faces: Uint32Array;
}

/** Une los vértices repetidos para saber qué triángulos comparten arista. */
export function weld(triangles: Triangles): Mesh {
  const corners = triangles.length / 3;
  const x = new Float64Array(corners);
  const y = new Float64Array(corners);
  const z = new Float64Array(corners);
  const faces = new Uint32Array(corners);
  const seen = new Map<string, number>();
  let count = 0;
  for (let i = 0; i < corners; i++) {
    const vx = Math.round(triangles[i * 3] * WELD);
    const vy = Math.round(triangles[i * 3 + 1] * WELD);
    const vz = Math.round(triangles[i * 3 + 2] * WELD);
    const key = `${vx},${vy},${vz}`;
    let index = seen.get(key);
    if (index === undefined) {
      index = count++;
      seen.set(key, index);
      x[index] = vx / WELD;
      y[index] = vy / WELD;
      z[index] = vz / WELD;
    }
    faces[i] = index;
  }
  return { x: x.subarray(0, count), y: y.subarray(0, count), z: z.subarray(0, count), faces };
}

/** Longitud de contorno en mm por tramo de voladizo: 25-50 %, 50-75 % y más de 75 % de la línea. */
export type OverhangLengths = [number, number, number];

/** Corta la malla en cada altura de `planes` (ordenadas) y devuelve los contornos rellenos. */
export function sliceMesh(
  mesh: Mesh,
  planes: Float64Array,
  layerHeight: number,
  lineWidth: number,
): { outlines: Paths[]; overhangs: OverhangLengths[] } {
  const { x, y, z, faces } = mesh;
  const vertexCount = x.length;
  // Cada segmento son dos aristas de la malla: la de entrada y la de salida.
  const segments: number[][] = Array.from(planes, () => []);
  const overhangs: OverhangLengths[] = Array.from(planes, () => [0, 0, 0]);

  const firstPlaneAbove = (value: number) => {
    let low = 0;
    let high = planes.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (planes[middle] > value) high = middle;
      else low = middle + 1;
    }
    return low;
  };

  const edgeKey = (a: number, b: number) => (a < b ? a * vertexCount + b : b * vertexCount + a);

  const pointOn = (key: number, plane: number) => {
    const a = Math.floor(key / vertexCount);
    const b = key % vertexCount;
    const t = (plane - z[a]) / (z[b] - z[a]);
    return {
      X: Math.round((x[a] + (x[b] - x[a]) * t) * SCALE),
      Y: Math.round((y[a] + (y[b] - y[a]) * t) * SCALE),
    };
  };

  for (let f = 0; f < faces.length; f += 3) {
    const corners = [faces[f], faces[f + 1], faces[f + 2]];
    if (corners[0] === corners[1] || corners[1] === corners[2] || corners[0] === corners[2]) continue;
    const bottom = Math.min(z[corners[0]], z[corners[1]], z[corners[2]]);
    const top = Math.max(z[corners[0]], z[corners[1]], z[corners[2]]);
    const slope = overhangClass(mesh, corners, layerHeight, lineWidth);
    for (let p = firstPlaneAbove(bottom); p < planes.length && planes[p] <= top; p++) {
      const plane = planes[p];
      let enter = -1;
      let exit = -1;
      for (let i = 0; i < 3; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 3];
        const aboveA = z[a] >= plane;
        const aboveB = z[b] >= plane;
        if (aboveA === aboveB) continue;
        if (aboveB) exit = edgeKey(a, b);
        else enter = edgeKey(a, b);
      }
      if (enter < 0 || exit < 0) continue;
      segments[p].push(enter, exit);
      if (slope >= 0) {
        const a = pointOn(enter, plane);
        const b = pointOn(exit, plane);
        overhangs[p][slope] += Math.hypot(a.X - b.X, a.Y - b.Y) / SCALE;
      }
    }
  }

  const outlines = segments.map((list, p) =>
    list.length ? clean(union(chain(list, (key) => pointOn(key, planes[p]))), 0.015) : [],
  );
  return { outlines, overhangs };
}

/** Cuánto sobresale cada capa de la anterior en esta cara: -1 si casi nada, o 0, 1 y 2 de menos a más. */
function overhangClass(mesh: Mesh, [a, b, c]: number[], layerHeight: number, lineWidth: number): number {
  const { x, y, z } = mesh;
  const ux = x[b] - x[a];
  const uy = y[b] - y[a];
  const uz = z[b] - z[a];
  const vx = x[c] - x[a];
  const vy = y[c] - y[a];
  const vz = z[c] - z[a];
  const down = -(ux * vy - uy * vx);
  if (down <= 0) return -1;
  const sideways = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz);
  const inTheAir = (layerHeight * down) / sideways / lineWidth;
  if (inTheAir < 0.25) return -1;
  return inTheAir < 0.5 ? 0 : inTheAir < 0.75 ? 1 : 2;
}

/** Encadena los segmentos sueltos de una capa en contornos cerrados. */
function chain(list: number[], pointOn: (key: number) => { X: number; Y: number }): Paths {
  const byEdge = new Map<number, number[]>();
  for (let i = 0; i < list.length; i++) {
    const at = byEdge.get(list[i]);
    if (at) at.push(i);
    else byEdge.set(list[i], [i]);
  }
  const used = new Uint8Array(list.length / 2);
  const closed: Paths = [];
  const loose: Paths = [];

  for (let start = 0; start < used.length; start++) {
    if (used[start]) continue;
    used[start] = 1;
    const first = list[start * 2];
    let current = list[start * 2 + 1];
    const path: Path = [pointOn(first), pointOn(current)];
    while (current !== first) {
      // Se prefiere seguir el sentido de la cara; si la malla tiene caras giradas, vale cualquiera.
      const candidates = byEdge.get(current)!.filter((i) => !used[i >> 1]);
      const next = candidates.find((i) => i % 2 === 0) ?? candidates[0];
      if (next === undefined) break;
      used[next >> 1] = 1;
      current = list[next ^ 1];
      path.push(pointOn(current));
    }
    (current === first ? closed : loose).push(path);
  }
  return loose.length ? closed.concat(closeLoose(loose)) : closed;
}

/** En mallas con agujeros, une cada tramo abierto con el extremo más cercano. */
function closeLoose(loose: Paths): Paths {
  const closed: Paths = [];
  const distance = (a: { X: number; Y: number }, b: { X: number; Y: number }) => Math.hypot(a.X - b.X, a.Y - b.Y);
  while (loose.length) {
    let path = loose.pop()!;
    for (;;) {
      const end = path[path.length - 1];
      let best = distance(end, path[0]);
      let index = -1;
      let reverse = false;
      for (let i = 0; i < loose.length; i++) {
        const toStart = distance(end, loose[i][0]);
        const toEnd = distance(end, loose[i][loose[i].length - 1]);
        if (Math.min(toStart, toEnd) < best) {
          best = Math.min(toStart, toEnd);
          index = i;
          reverse = toEnd < toStart;
        }
      }
      if (index < 0) break;
      const [next] = loose.splice(index, 1);
      path = path.concat(reverse ? next.reverse() : next);
    }
    if (path.length > 2) closed.push(path);
  }
  return closed;
}
