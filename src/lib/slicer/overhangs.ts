import { boxOf, difference, dropSmall, intersection, offset, SCALE, splitPieces, touch, union } from "./geometry";
import type { Box, Paths } from "./geometry";

export interface Overhang {
  /** Lo que se imprime en el aire. */
  hanging: Paths;
  /** La parte que además necesita soporte. */
  unsupported: Paths;
}

const MIN_STEEP_AREA = 0.01;
const LINE = 0.42;
/** Más cerca de la base que esto no cabe ningún soporte, en mm. */
const MIN_HEIGHT = 0.4;
/** Lo que sobresale más que esto siempre lleva soporte, en mm. */
const MAX_LEDGE = 3;
/** Un voladizo es pequeño si al encogerlo estos mm desaparece o cabe en un cuadrado de `SMALL_SIZE` mm. */
const SMALL_RADIUS = 2.5 * LINE;
const SMALL_SIZE = 2;

/** Un voladizo seguido, que va creciendo de una capa a la siguiente. */
interface Cluster {
  pieces: { layer: number; piece: Paths }[];
  /** Los de cada capa, ensanchados una línea. */
  parts: Paths;
  box: Box;
  needed: boolean;
}

/**
 * Busca los voladizos de cada capa y cuáles llevan soporte, con las reglas de Bambu Studio: los pequeños
 * se quedan sin él, salvo que empiecen flotando o sobresalgan mucho.
 */
export function findOverhangs(outlines: Paths[], height: number, thresholdAngle: number): Overhang[] {
  // El ángulo límite también cuenta como voladizo.
  const reach = height / Math.tan(((thresholdAngle + 1) * Math.PI) / 180);
  const kept: Paths[] = outlines.map(() => []);
  let open: Cluster[] = [];

  const close = (cluster: Cluster) => {
    if (!cluster.needed && isSmall(union(cluster.parts))) return;
    for (const { layer, piece } of cluster.pieces) kept[layer].push(...piece);
  };

  const steep = outlines.map((outline, i) => {
    if (i === 0 || outline === outlines[i - 1]) return [];
    return dropSmall(difference(outline, offset(outlines[i - 1], reach)), MIN_STEEP_AREA);
  });
  steep.forEach((paths, i) => {
    const next: Cluster[] = [];
    const beside = paths.length ? offset(outlines[i - 1], LINE) : [];
    const ledge = paths.length ? offset(outlines[i - 1], MAX_LEDGE + LINE) : [];
    for (const piece of splitPieces(paths)) {
      const part = offset(piece, LINE);
      const box = boxOf(part);
      let cluster = [...open, ...next].find(
        (one) =>
          touch(one.box, box) &&
          one.pieces.some((other) => other.layer === i - 1 && intersection(other.piece, part).length),
      );
      if (!cluster) cluster = { pieces: [], parts: [], box, needed: false };
      if (!next.includes(cluster)) next.push(cluster);
      cluster.pieces.push({ layer: i, piece });
      cluster.box = {
        left: Math.min(cluster.box.left, box.left),
        front: Math.min(cluster.box.front, box.front),
        right: Math.max(cluster.box.right, box.right),
        back: Math.max(cluster.box.back, box.back),
      };
      if (cluster.needed) continue;
      cluster.needed =
        !isSmall(part) || !intersection(piece, beside).length || difference(piece, ledge).length > 0;
      if (!cluster.needed) cluster.parts.push(...part);
    }
    for (const cluster of open) if (!next.includes(cluster)) close(cluster);
    open = next;
  });
  open.forEach(close);

  return outlines.map((outline, i) => {
    if (!steep[i].length) return { hanging: [], unsupported: [] };
    // Con que una franja sobresalga más de la cuenta, se sujeta todo lo que vuela a su alrededor.
    const over = difference(outline, outlines[i - 1]);
    return {
      hanging: intersection(offset(steep[i], reach), over),
      unsupported: i * height < MIN_HEIGHT ? [] : kept[i],
    };
  });
}

function isSmall(paths: Paths): boolean {
  const { left, right, front, back } = boxOf(offset(paths, -SMALL_RADIUS));
  return right - left < SMALL_SIZE * SCALE && back - front < SMALL_SIZE * SCALE;
}
