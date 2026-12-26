import { area, hatch, SCALE, type Paths } from "./geometry";
import { lineSpacing, perimeter, type Layer } from "./layers";
import { lineSeconds, loopMotion } from "./motion";
import type { MaterialProfile, PrinterProfile, PrintProfile, SliceEstimate } from "./types";

const SOLID_FROM = 0.95;
const GAP_LINE = 30;
const SUPPORT_LINE = 12;
/** Salto típico, sin retraer, entre dos paredes vecinas o dos zonas de relleno. */
const SHORT_TRAVEL = 2;
const CENTIMETERS = 1000;
/**
 * Velocidad media real del relleno giroide, en mm/s, según la densidad: son ondas, y cuanto
 * más cerradas, más frena en cada curva. Medida en el G-code de Bambu Studio.
 */
const GYROID_SPEEDS = [
  [0.05, 120],
  [0.1, 97],
  [0.15, 76],
  [0.2, 58],
  [0.25, 58],
  [0.3, 53],
  [0.4, 50],
  [0.5, 46],
  [0.55, 40],
  [0.6, 35.5],
  [0.65, 34],
  [0.8, 31],
  [0.95, 30],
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

    const travel = (distance: number) => {
      travelSeconds += lineSeconds(distance, printer.travelSpeed, printer.travelAcceleration, printer.jerk);
      if (distance > 2) travelSeconds += printer.retractionSeconds;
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

    const fill = (paths: Paths, step: number, angle: number, speed: number, link = 0) => {
      let row = NaN;
      let above: Segment[] = [];
      let current: Segment[] = [];
      hatch(paths, step, angle, (nextRow, from, to) => {
        if (nextRow !== row) {
          above = nextRow === row + 1 ? current : [];
          current = [];
          row = nextRow;
        }
        // Si toca una línea de la fila anterior, se une a ella sin dejar de extruir.
        const neighbour = above.find((line) => !line.linked && line.from <= to && line.to >= from);
        if (neighbour) {
          neighbour.linked = true;
          const gap = Math.min(Math.abs(neighbour.from - from), Math.abs(neighbour.to - to));
          layerSeconds += lineSeconds(Math.hypot(step, gap), speed, acceleration, printer.jerk);
          volume += link * spacing * h;
        } else {
          travel(SHORT_TRAVEL);
        }
        layerSeconds += lineSeconds(to - from, speed, acceleration, printer.jerk);
        volume += (to - from) * spacing * h;
        current.push({ from, to, linked: false });
      });
    };
    const diagonal = index % 2 ? Math.PI / 4 : (3 * Math.PI) / 4;
    const solidSpeed = limit(print.speeds.solidInfill, spacing, printer.firstLayerInfillSpeed);
    fill(layer.solid, spacing, diagonal, solidSpeed);
    if (layer.bridgeArea > 0 && density < SOLID_FROM) {
      layerSeconds += (layer.bridgeArea / spacing) * Math.max(0, 1 / printer.bridgeSpeed - 1 / solidSpeed);
    }
    if (density >= SOLID_FROM) {
      fill(layer.sparse, spacing, diagonal, solidSpeed);
    } else if (density > 0 && print.infillPattern === "gyroid") {
      // Las ondas se juntan un poco al apretarse, y sus extremos se unen siguiendo la pared.
      const waves = ((area(layer.sparse) * density) / spacing) * (1.02 - 0.12 * density);
      const length = waves + 0.25 * perimeter(layer.sparse);
      layerSeconds += length / Math.min(gyroidSpeed(density), solidSpeed);
      volume += length * spacing * h;
      for (let i = 0; i < layer.sparse.length; i++) travel(SHORT_TRAVEL);
    } else if (density > 0) {
      const speed = limit(print.speeds.sparseInfill, spacing, printer.firstLayerInfillSpeed);
      const step = (2 * spacing) / density;
      fill(layer.sparse, step, Math.PI / 4, speed, step / 2);
      fill(layer.sparse, step, (3 * Math.PI) / 4, speed, step / 2);
    }

    if (layer.gapArea > 0) {
      const length = layer.gapArea / spacing;
      layerSeconds += (length / GAP_LINE) * lineSeconds(GAP_LINE, solidSpeed, acceleration, printer.jerk);
      volume += layer.gapArea * h;
    }
    if (layer.supportArea > 0) {
      const length = (layer.supportArea * printer.supports.density) / spacing;
      const speed = limit(printer.supports.speed, spacing, printer.firstLayerSpeed);
      layerSeconds += (length / SUPPORT_LINE) * lineSeconds(SUPPORT_LINE, speed, acceleration, printer.jerk);
      supportVolume += length * spacing * h;
      travel(10);
    }

    seconds += Math.max(layerSeconds + travelSeconds, material.minLayerSeconds);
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
