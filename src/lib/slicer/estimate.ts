import { area, countPieces, hatch, lineSpacing, SCALE, type Paths } from "./geometry";
import { perimeter, type Layer } from "./layers";
import { lineSeconds, loopMotion } from "./motion";
import type { MaterialProfile, PrinterProfile, PrintProfile, SliceEstimate } from "./types";

/** Longitud habitual de las líneas en las franjas estrechas y en los zigzags, en mm. */
const GAP_LINE = 30;
const ZIGZAG_LINE = 2.5;
/** Las ramas de los soportes son círculos pequeños: frenan como si fueran tramos de estos mm. */
const BRANCH_LINE = 3;
/** Segundos para saltar de una rama a otra, con la retracción. */
const BRANCH_TRAVEL_SECONDS = 0.235;
/** Segundos para ir y volver de cada retal macizo junto a una pared inclinada. */
const PATCH_TRAVEL_SECONDS = 0.22;
/** Una capa que frena para enfriarse acaba tardando algo más del mínimo, por las aceleraciones. */
const COOLING = 1.1;
/** Salto típico, sin retraer, entre dos paredes vecinas o dos zonas macizas. */
const SHORT_TRAVEL = 2;
/** Los saltos dentro del relleno recorren esta parte del tamaño de la zona. */
const INFILL_TRAVEL = 0.4;
/** Tramos en los que se corta el giroide de cada zona. */
const GYROID_TRAVELS = 3;
const CENTIMETERS = 1000;
/**
 * Velocidad media real del relleno giroide, en mm/s, según la densidad: son ondas, y cuanto
 * más cerradas, más frena en cada curva. Medida en el G-code de Bambu Studio.
 */
const GYROID_SPEEDS = [
  [0.05, 88],
  [0.1, 63],
  [0.15, 55],
  [0.2, 47],
  [0.25, 43],
  [0.35, 38.5],
  [0.5, 35],
  [0.65, 32],
  [0.8, 30],
  [0.95, 28],
];

interface Segment {
  from: number;
  to: number;
  linked: boolean;
}

/** Simula la impresión de las capas y devuelve cuánto tarda y cuánto pesa la tanda. */
export function estimate(
  layers: Layer[],
  infill: number,
  print: PrintProfile,
  printer: PrinterProfile,
  material: MaterialProfile,
): SliceEstimate {
  const density = Math.min(1, Math.max(0, infill / 100));
  let seconds = printer.startSeconds;
  let volume = 0;
  let supportVolume = 0;

  layers.forEach((layer, index) => {
    const first = index === 0;
    const h = layer.height;
    const outerSpacing = lineSpacing(printer.outerWallWidth, h);
    const spacing = lineSpacing(printer.lineWidth, h);
    const limit = (speed: number, width: number, firstSpeed: number) =>
      Math.min(first ? firstSpeed : speed, material.maxFlow / (width * h));
    const acceleration = first ? printer.firstLayerAcceleration : print.acceleration;
    const wallAcceleration = first ? printer.firstLayerAcceleration : print.outerWallAcceleration;
    let layerSeconds = 0;
    let travelSeconds = 0;

    const travel = (distance: number, retract = distance > SHORT_TRAVEL) => {
      travelSeconds += lineSeconds(distance, printer.travelSpeed, printer.travelAcceleration, printer.jerk);
      if (retract) travelSeconds += printer.retractionSeconds;
    };

    let lastX = 0;
    let lastY = 0;
    const loops = (paths: Paths, speed: number, a: number, width: number, nextTo: boolean) => {
      for (const path of paths) {
        const x = path[0].X / SCALE;
        const y = path[0].Y / SCALE;
        travel(nextTo ? SHORT_TRAVEL : Math.hypot(x - lastX, y - lastY));
        lastX = x;
        lastY = y;
        const move = loopMotion(path, speed, a, printer.jerk);
        layerSeconds += move.seconds;
        volume += move.length * width * h;
      }
    };
    loops(
      layer.innerWalls,
      limit(print.speeds.innerWall, spacing, printer.firstLayerSpeed),
      acceleration,
      spacing,
      false,
    );
    loops(
      layer.outerWalls,
      limit(print.speeds.outerWall, outerSpacing, printer.firstLayerSpeed),
      wallAcceleration,
      outerSpacing,
      true,
    );

    if (!first) {
      const normal = limit(print.speeds.outerWall, outerSpacing, printer.firstLayerSpeed);
      layer.overhangs.forEach((length, i) => {
        layerSeconds += length * Math.max(0, 1 / printer.overhangSpeeds[i] - 1 / normal);
      });
    }

    const fill = (paths: Paths, step: number, angle: number, speed: number, link = 0, hop = SHORT_TRAVEL) => {
      let row = NaN;
      let above: Segment[] = [];
      let current: Segment[] = [];
      hatch(paths, step, angle, (nextRow, from, to) => {
        if (nextRow !== row) {
          above = nextRow === row + 1 ? current : [];
          current = [];
          row = nextRow;
        }
        // Si tiene al lado una línea de la fila anterior, se une a ella sin dejar de extruir.
        const neighbour = above.find((line) => !line.linked && line.from <= to + step && line.to >= from - step);
        if (neighbour) {
          neighbour.linked = true;
          const gap = Math.min(Math.abs(neighbour.from - from), Math.abs(neighbour.to - to));
          layerSeconds += lineSeconds(Math.hypot(step, gap), speed, acceleration, printer.jerk);
          volume += link * spacing * h;
        } else {
          travel(hop, false);
        }
        layerSeconds += lineSeconds(to - from, speed, acceleration, printer.jerk);
        volume += (to - from) * spacing * h;
        current.push({ from, to, linked: false });
      });
    };
    // Al relleno se entra desde la pared, retrayendo; dentro se salta de un tramo a otro sin retraer.
    const regions = countPieces(layer.sparse);
    const hop = regions && INFILL_TRAVEL * Math.sqrt(area(layer.sparse) / regions);
    if (density > 0) travelSeconds += regions * printer.retractionSeconds;
    travelSeconds += layer.patches * PATCH_TRAVEL_SECONDS;

    const diagonal = index % 2 ? Math.PI / 4 : (3 * Math.PI) / 4;
    const solidSpeed = limit(print.speeds.solidInfill, spacing, printer.firstLayerInfillSpeed);
    fill(layer.solid, spacing, diagonal, solidSpeed);
    if (layer.bridgeArea > 0 && density < 1) {
      layerSeconds += (layer.bridgeArea / spacing) * Math.max(0, 1 / printer.bridgeSpeed - 1 / solidSpeed);
    }
    if (density === 1) {
      fill(layer.sparse, spacing, diagonal, solidSpeed);
    } else if (density > 0 && print.infillPattern === "gyroid") {
      // Las ondas se juntan un poco al apretarse, y sus extremos se unen siguiendo la pared.
      const waves = ((area(layer.sparse) * density) / spacing) * (1.02 - 0.12 * density);
      const length = waves + 0.25 * perimeter(layer.sparse);
      layerSeconds += length / Math.min(gyroidSpeed(density), solidSpeed);
      volume += length * spacing * h;
      for (let i = 0; i < regions * GYROID_TRAVELS; i++) travel(hop, false);
    } else if (density > 0) {
      const speed = limit(print.speeds.sparseInfill, spacing, printer.firstLayerInfillSpeed);
      const step = (2 * spacing) / density;
      fill(layer.sparse, step, Math.PI / 4, speed, step / 2, hop);
      fill(layer.sparse, step, (3 * Math.PI) / 4, speed, step / 2, hop);
    }

    for (const [narrow, line] of [
      [layer.gapArea, GAP_LINE],
      [layer.zigzagArea, ZIGZAG_LINE],
    ]) {
      const length = narrow / spacing;
      layerSeconds += (length / line) * lineSeconds(line, solidSpeed, acceleration, printer.jerk);
      volume += narrow * h;
    }
    if (layer.support?.rings) {
      const { area: support, rings } = layer.support;
      const speed = limit(printer.supports.speed, outerSpacing, printer.firstLayerSpeed);
      const length = support / outerSpacing;
      layerSeconds += (length / BRANCH_LINE) * lineSeconds(BRANCH_LINE, speed, acceleration, printer.jerk);
      supportVolume += support * h;
      travelSeconds += rings * BRANCH_TRAVEL_SECONDS;
    }

    seconds += Math.max(layerSeconds + travelSeconds, material.minLayerSeconds * COOLING);
  });

  const toGrams = (material.density * material.flowRatio) / CENTIMETERS;
  return {
    seconds: Math.round(seconds * printer.timeFactor),
    grams: printer.startGrams + (volume + supportVolume) * toGrams,
    supportGrams: supportVolume * toGrams,
    layers: layers.length,
  };
}

function gyroidSpeed(density: number): number {
  const next = GYROID_SPEEDS.findIndex(([from]) => from >= density);
  if (next <= 0) return GYROID_SPEEDS.at(next)![1];
  const [[from, fast], [to, slow]] = [GYROID_SPEEDS[next - 1], GYROID_SPEEDS[next]];
  return fast + ((slow - fast) * (density - from)) / (to - from);
}

/** Suma varias tandas. */
export function addUp(estimates: SliceEstimate[]): SliceEstimate {
  return estimates.reduce((sum, one) => ({
    seconds: sum.seconds + one.seconds,
    grams: sum.grams + one.grams,
    supportGrams: sum.supportGrams + one.supportGrams,
    layers: sum.layers + one.layers,
  }));
}
