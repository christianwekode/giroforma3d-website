import { boxOf, hatch, lineSpacing, offset, SCALE, splitPieces, type Path, type Paths } from "./geometry";

/**
 * Soportes en árbol, con las reglas de Bambu Studio: de cada voladizo salen ramas finas que al bajar se
 * acercan a sus vecinas, se juntan al tocarse, engordan y rodean la pieza para llegar a la base.
 */

export interface LayerSupport {
  /** mm² de línea. */
  area: number;
  /** Anillos que se imprimen, uno por cada pared de cada rama. */
  rings: number;
}

interface Branch {
  x: number;
  y: number;
  /** Capa en la que toca la pieza. */
  start: number;
  /** Puntos que sujeta. */
  tips: number;
}

/** Cada cuántos milímetros de altura se guarda por dónde no pueden pasar las ramas. */
const STEP = 1;
/** Lo que se empiezan a apartar por cada milímetro que bajan, para rodear lo que tienen debajo. */
const DODGE = 0.5;
/** Distancia que dejan con la pieza, en mm. */
const GAP = 0.35;
const LINE = 0.42;
/** Separación entre los puntos que sujetan un voladizo, por el borde y por dentro, en mm. */
const EDGE_DISTANCE = 4;
const GRID_DISTANCE = 3;
const TIP_RADIUS = 1;
/** Cada rama empieza con un trocito de línea por dentro para agarrarse, en mm. */
const ANCHOR = 1.8;
/** Lo que engorda el radio de una rama por cada milímetro que baja: 5 grados. */
const GROWTH = Math.tan((5 * Math.PI) / 180);
/** Las ramas que ocupan más que un círculo de 13,7 mm llevan dos paredes. */
const DOUBLE_WALL_AREA = Math.PI * (13.7 / 2) ** 2;
/** Y también las más altas que esto, en su parte de arriba, en mm. */
const TALL_BRANCH = 100;
const TALL_BRANCH_TOP = 30;
/** Lo que se acercan dos ramas por cada mm que bajan: esto dividido por la distancia que las separa. */
const PULL = 4;
/** Las ramas recién nacidas todavía no atraen a las demás, en mm. */
const NEWBORN = 0.8;
/** Por debajo de esta altura las ramas bajan rectas, en mm. */
const FOOT_HEIGHT = 2;
/** La primera capa de cada rama es un disco casi macizo, con este borde alrededor en mm. */
const FOOT_BRIM = 2.1;
const FOOT_DENSITY = 0.9;

const radiusAt = (depth: number) => TIP_RADIUS + GROWTH * depth;

interface Disc {
  x: number;
  y: number;
  radius: number;
  tall: boolean;
}

/** Los discos que se solapan se imprimen como uno solo: devuelve la superficie y el borde de cada grupo. */
function joinDiscs(discs: Disc[]) {
  const near = discs.map((disc) =>
    discs.filter(
      (other) => other !== disc && Math.hypot(other.x - disc.x, other.y - disc.y) < other.radius + disc.radius,
    ),
  );
  const groups: { area: number; edge: number; tall: boolean }[] = [];
  const seen = new Set<Disc>();
  discs.forEach((first) => {
    if (seen.has(first)) return;
    const group = { area: 0, edge: 0, tall: false };
    const pending = [first];
    seen.add(first);
    for (let disc = pending.pop(); disc; disc = pending.pop()) {
      const others = near[discs.indexOf(disc)];
      const part = visible(disc, others);
      group.area += part * Math.PI * disc.radius ** 2;
      group.edge += part * 2 * Math.PI * (disc.radius - LINE / 2);
      group.tall ||= disc.tall;
      for (const other of others) {
        if (seen.has(other)) continue;
        seen.add(other);
        pending.push(other);
      }
    }
    groups.push(group);
  });
  return groups;
}

/** Parte del borde de un disco que no tapan los demás. */
function visible({ x, y, radius }: Disc, others: Disc[]): number {
  if (!others.length) return 1;
  const free = DIRECTIONS.filter(([cos, sin]) =>
    others.every((other) => Math.hypot(other.x - x - radius * cos, other.y - y - radius * sin) >= other.radius),
  );
  return free.length / DIRECTIONS.length;
}

const DIRECTIONS = Array.from({ length: 16 }, (_, i) => [
  Math.cos((i * Math.PI) / 8 + 0.1),
  Math.sin((i * Math.PI) / 8 + 0.1),
]);

/**
 * `overhangs[i]` es lo que hay que sujetar de la capa `i`. Devuelve los soportes que se imprimen junto a
 * cada capa.
 */
export function treeSupports(overhangs: Paths[], outlines: Paths[], height: number): LayerSupport[] {
  const supports = outlines.map((): LayerSupport => ({ area: 0, rings: 0 }));
  if (!overhangs.some((overhang) => overhang.length)) return supports;
  const step = Math.max(1, Math.round(STEP / height));
  const map = new ObstacleMap(outlines, step);
  const spacing = lineSpacing(LINE, height);
  let branches: Branch[] = [];

  for (let i = outlines.length - 1; i > 0; i--) {
    map.level = Math.min(map.levels - 1, Math.floor((i - 1) / step));
    branches.push(...tipsOf(overhangs[i], i));
    if (!branches.length) continue;
    branches = drop(branches, i, height, map);

    const discs = branches.map(({ x, y, start }): Disc => {
      const depth = (start - i) * height;
      const tall = start * height > TALL_BRANCH && depth < TALL_BRANCH_TOP;
      return { x, y, radius: radiusAt(depth) + (i === 1 ? FOOT_BRIM : 0), tall };
    });
    const layer = supports[i - 1];
    for (const { area, edge, tall } of joinDiscs(discs)) {
      const walls = i > 1 && (tall || area > DOUBLE_WALL_AREA) ? 2 : 1;
      layer.rings += walls;
      layer.area += i === 1 ? FOOT_DENSITY * area : walls * (edge + ANCHOR) * spacing;
    }
  }
  return supports;
}

/** Puntos que sujetan un voladizo: en las esquinas, a lo largo del borde y en una cuadrícula por dentro. */
function tipsOf(overhang: Paths | undefined, start: number): Branch[] {
  if (!overhang?.length) return [];
  const used = new Set<string>();
  const tips: Branch[] = [];
  const add = (x: number, y: number) => {
    const key = `${Math.trunc(x / TIP_RADIUS)},${Math.trunc(y / TIP_RADIUS)}`;
    if (used.has(key)) return;
    used.add(key);
    tips.push({ x, y, start, tips: 1 });
  };
  for (const piece of splitPieces(overhang)) {
    corners(piece[0], add);
    for (const path of piece) alongEdge(path, add);
    const { left, right, front, back } = boxOf(piece);
    if (Math.min(right - left, back - front) < 2 * TIP_RADIUS * SCALE) continue;
    hatch(offset(piece, -TIP_RADIUS), GRID_DISTANCE, GRID_ANGLE, (row, from, to) => {
      const y = (row + 0.5) * GRID_DISTANCE;
      for (let x = Math.ceil(from / GRID_DISTANCE) * GRID_DISTANCE; x <= to; x += GRID_DISTANCE) {
        add(x * Math.cos(GRID_ANGLE) - y * Math.sin(GRID_ANGLE), x * Math.sin(GRID_ANGLE) + y * Math.cos(GRID_ANGLE));
      }
    });
  }
  return tips;
}

const GRID_ANGLE = (22 * Math.PI) / 180;

/** Esquinas de menos de 135 grados. */
function corners(path: Path, add: (x: number, y: number) => void) {
  path.forEach((point, i) => {
    const before = path[(i - 1 + path.length) % path.length];
    const after = path[(i + 1) % path.length];
    const [ax, ay, bx, by] = [point.X - before.X, point.Y - before.Y, point.X - after.X, point.Y - after.Y];
    if (ax * bx + ay * by > -0.7 * Math.hypot(ax, ay) * Math.hypot(bx, by)) add(point.X / SCALE, point.Y / SCALE);
  });
}

function alongEdge(path: Path, add: (x: number, y: number) => void) {
  let left = 0;
  path.forEach((a, i) => {
    const b = path[(i + 1) % path.length];
    const length = Math.hypot(b.X - a.X, b.Y - a.Y) / SCALE;
    let at = left;
    for (; at < length; at += EDGE_DISTANCE) {
      add((a.X + ((b.X - a.X) * at) / length) / SCALE, (a.Y + ((b.Y - a.Y) * at) / length) / SCALE);
    }
    left = at - length;
  });
}

/** Baja las ramas una capa: se acercan a sus vecinas, rodean la pieza y las que se tocan se juntan. */
function drop(branches: Branch[], layer: number, height: number, map: ObstacleMap): Branch[] {
  const reach = Math.min(height, LINE);
  const z = layer * height;
  const neighbours = spanningTree(branches);
  const gone = new Set<Branch>();
  branches.forEach((branch, i) => {
    if (gone.has(branch)) return;
    for (const j of neighbours[i]) {
      const other = branches[j];
      if (gone.has(other) || Math.hypot(other.x - branch.x, other.y - branch.y) >= reach) continue;
      // La más vieja, que es la más gruesa, absorbe a la otra.
      const [old, young] = branch.start >= other.start ? [branch, other] : [other, branch];
      old.tips += young.tips;
      gone.add(young);
      if (young === branch) return;
    }
  });
  if (z <= FOOT_HEIGHT) return branches.filter((branch) => !gone.has(branch));

  const moved = branches.map((branch, i) => {
    let [dx, dy] = [0, 0];
    if (gone.has(branch)) return branch;
    for (const j of neighbours[i]) {
      const other = branches[j];
      if (gone.has(other) || (other.start - layer) * height < NEWBORN) continue;
      const [x, y] = [other.x - branch.x, other.y - branch.y];
      const distance = Math.hypot(x, y);
      const depth = (Math.max(branch.start, other.start) - layer) * height;
      if (!distance || distance > z - FOOT_HEIGHT + radiusAt(depth + z) || !map.clear(branch, other)) continue;
      const weight = other.tips > branch.tips ? Math.sqrt((2 * other.tips) / (branch.tips + other.tips)) : 1;
      dx += (PULL * height * weight * x) / distance ** 2;
      dy += (PULL * height * weight * y) / distance ** 2;
    }
    const missing = map.missing(branch.x, branch.y) + radiusAt((branch.start - layer) * height) + GAP;
    if (missing > 0) {
      const [x, y] = map.outwards(branch.x, branch.y);
      dx += x / missing;
      dy += y / missing;
    }
    const scale = Math.min(1, reach / Math.hypot(dx, dy) || 0);
    return { ...branch, x: branch.x + dx * scale, y: branch.y + dy * scale };
  });
  // Las que tocan la pieza se quedan apoyadas en ella.
  return moved.filter((branch, i) => !gone.has(branches[i]) && !map.inside(branch.x, branch.y));
}

/** Vecinas de cada rama en el árbol más corto que las une todas (algoritmo de Prim). */
function spanningTree(branches: Branch[]): number[][] {
  const n = branches.length;
  const neighbours: number[][] = branches.map(() => []);
  const nearest = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const pending = Array.from({ length: n }, (_, i) => i);
  let last = 0;
  if (n) pending.shift();
  while (pending.length) {
    const { x, y } = branches[last];
    let best = 0;
    for (let k = 0; k < pending.length; k++) {
      const i = pending[k];
      const distance = (branches[i].x - x) ** 2 + (branches[i].y - y) ** 2;
      if (distance < nearest[i]) {
        nearest[i] = distance;
        parent[i] = last;
      }
      if (nearest[i] < nearest[pending[best]]) best = k;
    }
    last = pending[best];
    pending[best] = pending[pending.length - 1];
    pending.pop();
    neighbours[last].push(parent[last]);
    neighbours[parent[last]].push(last);
  }
  return neighbours;
}

/** Milímetros de margen alrededor de la pieza, para que las ramas la puedan rodear. */
const MARGIN = 12;
/** Las distancias se guardan en enteros: 1 mm = 32 unidades. */
const UNIT = 32;

/** Por dónde no pueden bajar las ramas, cada `STEP` mm de altura y en casillas de 1 mm. */
class ObstacleMap {
  level = 0;
  readonly levels: number;
  private readonly left: number;
  private readonly front: number;
  private readonly width: number;
  private readonly depth: number;
  /** Distancia de cada casilla al borde de la pieza: positiva dentro y negativa fuera. */
  private readonly piece: Int16Array[] = [];
  /** Lo que le falta apartarse a una rama para librar todo lo que tiene debajo. Si es negativa, le sobra. */
  private readonly blocked: Int16Array[] = [];

  constructor(outlines: Paths[], step: number) {
    const box = boxOf(outlines.flat());
    this.left = Math.floor(box.left / SCALE) - MARGIN;
    this.front = Math.floor(box.front / SCALE) - MARGIN;
    this.width = Math.ceil(box.right / SCALE) - this.left + MARGIN;
    this.depth = Math.ceil(box.back / SCALE) - this.front + MARGIN;
    this.levels = Math.ceil((outlines.length - 1) / step);
    for (let level = 0; level < this.levels; level++) {
      const piece = this.distances(this.fill(outlines[level * step]));
      const below = this.blocked[level - 1];
      const blocked = below ? piece.map((value, i) => Math.max(value, below[i] - DODGE * STEP * UNIT)) : piece;
      this.piece.push(piece);
      this.blocked.push(blocked);
    }
  }

  private fill(outline: Paths): Uint8Array {
    const cells = new Uint8Array(this.width * this.depth);
    hatch(outline, 1, 0, (row, from, to) => {
      const start = (row - this.front) * this.width - this.left;
      cells.fill(1, start + Math.round(from), start + Math.round(to));
    });
    return cells;
  }

  private distances(cells: Uint8Array): Int16Array {
    const { width } = this;
    const far = new Float32Array(cells.length).fill(MAX_DISTANCE);
    const relax = (i: number, side: number) => {
      for (const [offset, distance] of [
        [side, 1],
        [side * width, 1],
        [side * (width - 1), Math.SQRT2],
        [side * (width + 1), Math.SQRT2],
      ]) {
        const other = i - offset;
        if (other < 0 || other >= cells.length) continue;
        far[i] = Math.min(far[i], cells[other] === cells[i] ? far[other] + distance : distance / 2);
      }
    };
    for (let i = 0; i < cells.length; i++) relax(i, 1);
    for (let i = cells.length - 1; i >= 0; i--) relax(i, -1);
    return Int16Array.from(far, (value, i) => (cells[i] ? value : -value) * UNIT);
  }

  private at(map: Int16Array[], x: number, y: number): number {
    const column = Math.floor(x) - this.left;
    const row = Math.floor(y) - this.front;
    if (column < 0 || column >= this.width || row < 0 || row >= this.depth) return -MARGIN;
    return map[this.level][row * this.width + column] / UNIT;
  }

  /** Milímetros que le faltan a una rama sin grosor para librar lo que tiene debajo. */
  missing(x: number, y: number): number {
    return this.at(this.blocked, x, y);
  }

  /** Dirección por la que antes se libra. */
  outwards(x: number, y: number): [number, number] {
    const dx = this.at(this.blocked, x - 1, y) - this.at(this.blocked, x + 1, y);
    const dy = this.at(this.blocked, x, y - 1) - this.at(this.blocked, x, y + 1);
    const length = Math.hypot(dx, dy);
    return length ? [dx / length, dy / length] : [0, 0];
  }

  inside(x: number, y: number): boolean {
    return this.at(this.piece, x, y) > 0;
  }

  /** Si dos ramas se pueden juntar sin atravesar la pieza. */
  clear(a: Branch, b: Branch): boolean {
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y));
    for (let i = 1; i < steps; i++) {
      if (this.inside(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
    }
    return true;
  }
}

const MAX_DISTANCE = 1000;
