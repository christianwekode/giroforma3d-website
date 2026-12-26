import { area, difference, dropSmall, intersection, offset, open, union, type Paths } from "./geometry";
import { sliceMesh, weld, type OverhangLengths } from "./contours";
import type { PrinterProfile, PrintProfile, Triangles } from "./types";

/** Geometría de una capa ya laminada, independiente del relleno y del material. */
export interface Layer {
  height: number;
  outerWalls: Paths;
  innerWalls: Paths;
  /** Zona que se imprime maciza: tapas, bases y huecos estrechos. */
  solid: Paths;
  /** Zona que admite el porcentaje de relleno. */
  sparse: Paths;
  /** mm² de franjas estrechas, que se rellenan a lo largo con una línea fina. */
  gapArea: number;
  /** mm² macizos que se imprimen sobre relleno, a velocidad de puente. */
  bridgeArea: number;
  overhangs: OverhangLengths;
  /** mm² de soporte. */
  supportArea: number;
}

/** Ancho útil de una línea: la sección del hilo es un rectángulo con los lados redondeados. */
export const lineSpacing = (width: number, height: number) => width - height * (1 - Math.PI / 4);

const MIN_SPARSE_AREA = 15;
const NARROW_WIDTH = 1;
const NARROW_SOLID = 1.8;
const INFILL_OVERLAP = 0.15;
const SUPPORT_GAP = 0.35;
const MIN_STEEP_AREA = 0.5;
/** Hueco entre dos apoyos que la impresora salta sin soporte, en mm. */
const MAX_BRIDGE = 10;

export function sliceLayers(
  triangles: Triangles,
  print: PrintProfile,
  printer: PrinterProfile,
  onProgress?: (fraction: number) => void,
): Layer[] {
  const mesh = weld(triangles);
  let bottom = Infinity;
  let top = -Infinity;
  for (const value of mesh.z) {
    if (value < bottom) bottom = value;
    if (value > top) top = value;
  }
  const first = printer.firstLayerHeight;
  const h = print.layerHeight;
  const count = Math.max(1, 1 + Math.round((top - bottom - first) / h));
  const planes = Float64Array.from({ length: count }, (_, i) =>
    i === 0 ? bottom + Math.min(first, top - bottom) / 2 : bottom + first + (i - 0.5) * h,
  );

  const cut = sliceMesh(mesh, planes, h, printer.outerWallWidth);
  const outlines = shareRepeated(cut.outlines);
  onProgress?.(0.3);

  const covered = {
    top: windowIntersections(outlines, print.topLayers, 1),
    bottom: windowIntersections(outlines, print.bottomLayers, -print.bottomLayers),
  };
  onProgress?.(0.5);

  const cache = new Map<Paths, Pick<Layer, "outerWalls" | "innerWalls" | "gapArea"> & { inside: Paths }>();
  const layers: Layer[] = [];
  let previous: { key: Paths[]; layer: Layer } | undefined;

  for (let i = 0; i < count; i++) {
    const height = i === 0 ? first : h;
    const outline = outlines[i];
    // La primera capa tiene otra altura, así que no comparte el cálculo con las demás.
    let shell = i === 0 ? undefined : cache.get(outline);
    if (!shell) {
      cache.clear();
      shell = buildWalls(outline, height, printer);
      if (i > 0) cache.set(outline, shell);
    }
    const key = [outline, covered.top[i], covered.bottom[i]];
    if (i > 1 && previous && key.every((paths, k) => paths === previous!.key[k])) {
      layers.push({ ...previous.layer, bridgeArea: 0, overhangs: cut.overhangs[i] });
    } else {
      const hidden = intersection(covered.top[i], covered.bottom[i]);
      const candidate = intersection(shell.inside, hidden);
      const sparse = dropSmall(open(candidate, NARROW_WIDTH), MIN_SPARSE_AREA);
      const filled = sparse.length ? difference(shell.inside, sparse) : shell.inside;
      const solid = open(filled, NARROW_SOLID);
      const layer: Layer = {
        height,
        outerWalls: shell.outerWalls,
        innerWalls: shell.innerWalls,
        gapArea: shell.gapArea + Math.max(0, area(filled) - area(solid)),
        solid,
        sparse,
        bridgeArea: i > 0 ? area(intersection(solid, layers[i - 1].sparse)) : 0,
        overhangs: cut.overhangs[i],
        supportArea: 0,
      };
      layers.push(layer);
      previous = { key, layer };
    }
    if (i % 20 === 0) onProgress?.(0.5 + (0.35 * i) / count);
  }

  if (printer.supports.enabled) addSupports(layers, outlines, h, print.supportAngle);
  onProgress?.(1);
  return layers;
}

/** Si dos capas seguidas son iguales comparten el mismo objeto, y así se reutiliza lo ya calculado. */
function shareRepeated(outlines: Paths[]): Paths[] {
  for (let i = 1; i < outlines.length; i++) {
    const a = outlines[i - 1];
    const b = outlines[i];
    const same =
      a.length === b.length &&
      a.every((path, p) => {
        const other = b[p];
        return (
          path.length === other.length &&
          path.every((point, q) => Math.abs(point.X - other[q].X) <= 2 && Math.abs(point.Y - other[q].Y) <= 2)
        );
      });
    if (same) outlines[i] = a;
  }
  return outlines;
}

/**
 * Para cada capa `i`, la intersección de `size` capas a partir de `i + shift`.
 * Se resuelve por bloques para no repetir intersecciones.
 */
function windowIntersections(outlines: Paths[], size: number, shift: number): Paths[] {
  const n = outlines.length;
  const prefix: Paths[] = new Array(n);
  const suffix: Paths[] = new Array(n);
  for (let i = 0; i < n; i++) prefix[i] = i % size === 0 ? outlines[i] : intersection(prefix[i - 1], outlines[i]);
  for (let i = n - 1; i >= 0; i--)
    suffix[i] = i === n - 1 || i % size === size - 1 ? outlines[i] : intersection(outlines[i], suffix[i + 1]);
  const nothing: Paths = [];
  return outlines.map((_, i) => {
    const from = i + shift;
    const to = from + size - 1;
    if (from < 0 || to >= n) return nothing;
    return intersection(suffix[from], prefix[to]);
  });
}

function buildWalls(outline: Paths, height: number, printer: PrinterProfile) {
  const outer = lineSpacing(printer.outerWallWidth, height);
  const inner = lineSpacing(printer.lineWidth, height);
  const outerWalls = offset(outline, -printer.outerWallWidth / 2);
  const innerWalls: Paths = [];
  let depth = (printer.outerWallWidth + outer) / 2;
  let printed = perimeter(outerWalls) * outer;
  for (let wall = 1; wall < printer.walls; wall++) {
    const loops = offset(outline, -(depth + inner / 2));
    innerWalls.push(...loops);
    printed += perimeter(loops) * inner;
    depth += inner;
  }
  const inside = offset(outline, -(depth - INFILL_OVERLAP * inner));
  // Lo que no cubren las paredes ni el interior son huecos finos entre paredes.
  const gapArea = Math.max(0, area(outline) - printed - area(offset(outline, -depth)));
  return { outerWalls, innerWalls, inside, gapArea };
}

/** Longitud de los contornos en mm. */
export function perimeter(paths: Paths): number {
  let total = 0;
  for (const path of paths) {
    let last = path[path.length - 1];
    for (const point of path) {
      total += Math.hypot(point.X - last.X, point.Y - last.Y);
      last = point;
    }
  }
  return total / 10_000;
}

/** Une las zonas separadas por menos de `gap` milímetros. */
const closeGaps = (paths: Paths, gap: number) => offset(offset(paths, gap / 2), -gap / 2);

/** Recorre el modelo de arriba abajo acumulando la sombra de lo que queda en el aire. */
function addSupports(layers: Layer[], outlines: Paths[], height: number, thresholdAngle: number) {
  const reach = height / Math.tan((thresholdAngle * Math.PI) / 180);
  let shadow: Paths = [];
  for (let i = layers.length - 1; i > 0; i--) {
    if (outlines[i] !== outlines[i - 1]) {
      // Con que una franja sobresalga más de la cuenta, se sujeta todo lo que vuela a su alrededor.
      let steep = dropSmall(difference(outlines[i], offset(outlines[i - 1], reach)), MIN_STEEP_AREA);
      if (steep.length) steep = dropSmall(difference(steep, closeGaps(outlines[i - 1], MAX_BRIDGE)), MIN_STEEP_AREA);
      if (steep.length) {
        const hanging = difference(outlines[i], outlines[i - 1]);
        shadow = union(shadow, intersection(offset(steep, reach), hanging));
      }
    }
    if (!shadow.length) continue;
    shadow = dropSmall(difference(shadow, outlines[i - 1]), 0.01);
    layers[i - 1].supportArea = area(dropSmall(difference(shadow, offset(outlines[i - 1], SUPPORT_GAP)), 1));
  }
}
