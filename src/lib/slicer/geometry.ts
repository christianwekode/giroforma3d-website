import ClipperLib, { type Path, type Paths } from "clipper-lib";

/** Clipper trabaja con enteros: 1 mm = 10 000 unidades. */
export const SCALE = 10_000;
const AREA_SCALE = SCALE * SCALE;

export type { Path, Paths };

const { ClipType, PolyType, PolyFillType, JoinType, EndType } = ClipperLib;
const NON_ZERO = PolyFillType.pftNonZero;

function run(op: number, subject: Paths, clip: Paths): Paths {
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(subject, PolyType.ptSubject, true);
  if (clip.length) clipper.AddPaths(clip, PolyType.ptClip, true);
  const out: Paths = [];
  clipper.Execute(op, out, NON_ZERO, NON_ZERO);
  return out;
}

export function union(a: Paths, b: Paths = []): Paths {
  if (!a.length && !b.length) return [];
  return run(ClipType.ctUnion, a.length ? a : b, a.length ? b : []);
}

export function difference(a: Paths, b: Paths): Paths {
  if (!a.length || !b.length) return a;
  return run(ClipType.ctDifference, a, b);
}

export function intersection(a: Paths, b: Paths): Paths {
  if (!a.length || !b.length) return [];
  return a === b ? a : run(ClipType.ctIntersection, a, b);
}

/** Desplaza los contornos: positivo hacia fuera, negativo hacia dentro. En mm. */
export function offset(paths: Paths, mm: number): Paths {
  if (!paths.length || mm === 0) return paths;
  const tool = new ClipperLib.ClipperOffset(2, 0.02 * SCALE);
  tool.AddPaths(paths, JoinType.jtMiter, EndType.etClosedPolygon);
  const out: Paths = [];
  tool.Execute(out, mm * SCALE);
  return out;
}

/** Elimina lo que sea más estrecho que `width` mm. */
export function open(paths: Paths, width: number): Paths {
  return offset(offset(paths, -width / 2), width / 2);
}

export function clean(paths: Paths, mm: number): Paths {
  return ClipperLib.Clipper.CleanPolygons(paths, mm * SCALE).filter((path) => path.length > 2);
}

/** Área neta en mm², con los huecos descontados. */
export function area(paths: Paths): number {
  let total = 0;
  for (const path of paths) total += ClipperLib.Clipper.Area(path);
  return Math.abs(total) / AREA_SCALE;
}

/** Cuántas zonas separadas hay, sin contar sus huecos. */
export function countPieces(paths: Paths): number {
  return paths.reduce((count, path) => (ClipperLib.Clipper.Orientation(path) ? count + 1 : count), 0);
}

/** Separa las zonas, cada una con sus huecos. */
export function splitPieces(paths: Paths): Paths[] {
  if (countPieces(paths) < 2) return paths.length ? [paths] : [];
  const pieces = paths.filter((path) => ClipperLib.Clipper.Orientation(path)).map((path) => [path]);
  for (const path of paths) {
    if (ClipperLib.Clipper.Orientation(path)) continue;
    pieces.find(([outer]) => ClipperLib.Clipper.PointInPolygon(path[0], outer))?.push(path);
  }
  return pieces;
}

export interface Box {
  left: number;
  front: number;
  right: number;
  back: number;
}

/** Rectángulo que ocupan los contornos, en unidades de Clipper. */
export function boxOf(paths: Paths): Box {
  const box = { left: Infinity, front: Infinity, right: -Infinity, back: -Infinity };
  for (const path of paths) {
    for (const { X, Y } of path) {
      if (X < box.left) box.left = X;
      if (X > box.right) box.right = X;
      if (Y < box.front) box.front = Y;
      if (Y > box.back) box.back = Y;
    }
  }
  return box;
}

export const touch = (a: Box, b: Box) =>
  a.left <= b.right && b.left <= a.right && a.front <= b.back && b.front <= a.back;

export function dropSmall(paths: Paths, minArea: number): Paths {
  return paths.filter((path) => Math.abs(ClipperLib.Clipper.Area(path)) / AREA_SCALE >= minArea);
}

/**
 * Llama a `emit` con cada tramo de una trama de líneas paralelas recortada a la región.
 * Las coordenadas van en mm, en el sistema girado `angle` radianes.
 */
export function hatch(
  paths: Paths,
  spacing: number,
  angle: number,
  emit: (row: number, from: number, to: number) => void,
): void {
  if (!paths.length) return;
  const cos = Math.cos(angle) / SCALE;
  const sin = Math.sin(angle) / SCALE;
  const rows = new Map<number, number[]>();
  for (const path of paths) {
    let previous = path[path.length - 1];
    let px = previous.X * cos + previous.Y * sin;
    let py = previous.Y * cos - previous.X * sin;
    for (const point of path) {
      const x = point.X * cos + point.Y * sin;
      const y = point.Y * cos - point.X * sin;
      const first = Math.ceil(Math.min(py, y) / spacing - 0.5);
      const last = Math.ceil(Math.max(py, y) / spacing - 0.5) - 1;
      for (let row = first; row <= last; row++) {
        const cut = px + (((row + 0.5) * spacing - py) * (x - px)) / (y - py);
        const cuts = rows.get(row);
        if (cuts) cuts.push(cut);
        else rows.set(row, [cut]);
      }
      previous = point;
      px = x;
      py = y;
    }
  }
  for (const row of [...rows.keys()].sort((a, b) => a - b)) {
    const cuts = rows.get(row)!.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) emit(row, cuts[i], cuts[i + 1]);
  }
}

/** Ancho útil de una línea: la sección del hilo es un rectángulo con los lados redondeados. */
export const lineSpacing = (width: number, height: number) => width - height * (1 - Math.PI / 4);
