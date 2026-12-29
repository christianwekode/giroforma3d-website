import type { Triangles } from "../slicer/types";
import { boundsOf, fits, volumeOf, type Bounds, type ModelInfo, type Size } from "./measure";

export interface Layout {
  /** Lo que se imprime en cada tanda, ya colocado. */
  beds: Triangles[];
  info: ModelInfo;
  /** Si es `false`, alguna pieza no cabe en la impresora. */
  fits: boolean;
}

/** Separación entre piezas, en mm. */
const GAP = 5;
/** Diferencia de altura por debajo de la cual dos piezas están apoyadas en el mismo plano. */
const SAME_PLANE = 0.05;
const WIDTHS_TO_TRY = 16;

/**
 * Coloca las piezas del archivo en la impresora. Respeta la disposición original si vale;
 * si no, las apoya todas en la base y las junta, en varias tandas cuando no caben en una.
 */
export function layOut(pieces: Triangles[], buildVolume: Size): Layout {
  const boxes = pieces.map(boundsOf);
  const fitting = boxes.map((box) => fits(box.size, buildVolume));
  // La más grande es la que se enseña, y si alguna no cabe tiene que ser esa.
  const largest = boxes.reduce((best, box, i) => {
    const order = Number(fitting[best]) - Number(fitting[i]) || bulk(box) - bulk(boxes[best]);
    return order > 0 ? i : best;
  }, 0);
  return {
    beds: pieces.length === 1 ? pieces : place(pieces, boxes, buildVolume),
    info: {
      size: boxes[largest].size,
      volume: pieces.reduce((sum, piece) => sum + volumeOf(piece), 0),
      pieces: pieces.length,
    },
    fits: fitting.every(Boolean),
  };
}

/** Cuántas veces cabe esta tanda en la base, colocando las copias en filas. */
export function copiesPerBed(bed: Triangles, buildVolume: Size): number {
  const { size } = boundsOf(bed);
  const along = (axis: 0 | 1) => Math.floor((buildVolume[axis] + GAP) / (size[axis] + GAP));
  return Math.max(1, along(0) * along(1));
}

const bulk = ({ size }: Bounds) => size[0] * size[1] * size[2];

function place(pieces: Triangles[], boxes: Bounds[], buildVolume: Size): Triangles[] {
  if (canStay(boxes, buildVolume)) {
    return [join(pieces.map((piece, i) => move(piece, 0, 0, -boxes[i].min[2])))];
  }
  const spots = pack(
    boxes.map((box) => box.size),
    buildVolume,
  );
  const beds: Triangles[][] = [];
  pieces.forEach((piece, i) => {
    const { bed, x, y } = spots[i];
    const [left, front, bottom] = boxes[i].min;
    (beds[bed] ??= []).push(move(piece, x - left, y - front, -bottom));
  });
  return beds.map(join);
}

/** Si las piezas caben tal y como vienen, sin quedar unas encima de otras al apoyarlas. */
function canStay(boxes: Bounds[], buildVolume: Size): boolean {
  for (const axis of [0, 1]) {
    const from = Math.min(...boxes.map((box) => box.min[axis]));
    const to = Math.max(...boxes.map((box) => box.min[axis] + box.size[axis]));
    if (to - from > buildVolume[axis]) return false;
  }
  const overlap = (a: Bounds, b: Bounds) =>
    [0, 1].every((axis) => a.min[axis] < b.min[axis] + b.size[axis] && b.min[axis] < a.min[axis] + a.size[axis]);
  return boxes.every((a, i) =>
    boxes.slice(i + 1).every((b) => Math.abs(a.min[2] - b.min[2]) <= SAME_PLANE || !overlap(a, b)),
  );
}

interface Spot {
  bed: number;
  x: number;
  y: number;
}

/** Coloca rectángulos en filas. Prueba varios anchos y se queda con el que ocupa menos tandas y queda más compacto. */
function pack(sizes: Size[], [bedWidth, bedDepth]: Size): Spot[] {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1]);
  const widest = Math.max(...sizes.map((size) => size[0]));
  let best: { spots: Spot[]; beds: number; side: number } | undefined;
  for (let step = 0; step <= WIDTHS_TO_TRY; step++) {
    const limit = widest + (Math.max(0, bedWidth - widest) * step) / WIDTHS_TO_TRY;
    const spots: Spot[] = [];
    let [bed, x, y, rowDepth, side] = [0, 0, 0, 0, 0];
    for (const i of order) {
      const [width, depth] = sizes[i];
      if (x > 0 && x + width > limit) [x, y, rowDepth] = [0, y + rowDepth + GAP, 0];
      if (y > 0 && y + depth > bedDepth) [bed, x, y, rowDepth] = [bed + 1, 0, 0, 0];
      spots[i] = { bed, x, y };
      side = Math.max(side, x + width, y + depth);
      x += width + GAP;
      rowDepth = Math.max(rowDepth, depth);
    }
    if (!best || bed < best.beds || (bed === best.beds && side < best.side)) best = { spots, beds: bed, side };
  }
  return best!.spots;
}

function move(triangles: Triangles, x: number, y: number, z: number): Triangles {
  const by = [x, y, z];
  return triangles.map((value, i) => value + by[i % 3]);
}

function join(parts: Triangles[]): Triangles {
  const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
