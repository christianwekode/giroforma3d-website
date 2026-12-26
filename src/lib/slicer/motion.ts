import { SCALE, type Path } from "./geometry";

/** Segundos para recorrer `length` mm saliendo y llegando a velocidad `corner`. */
export function lineSeconds(length: number, speed: number, acceleration: number, corner: number): number {
  if (length <= 0) return 0;
  const slow = Math.min(corner, speed);
  const ramp = (speed * speed - slow * slow) / acceleration;
  if (length >= ramp) return (2 * (speed - slow)) / acceleration + (length - ramp) / speed;
  const peak = Math.sqrt(slow * slow + length * acceleration);
  return (2 * (peak - slow)) / acceleration;
}

/** Longitud en mm y segundos de un contorno cerrado, frenando en las esquinas como la impresora. */
export function loopMotion(
  path: Path,
  speed: number,
  acceleration: number,
  jerk: number,
): { length: number; seconds: number } {
  const n = path.length;
  const lengths = new Float64Array(n);
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  let length = 0;
  for (let i = 0; i < n; i++) {
    const a = path[i];
    const b = path[(i + 1) % n];
    const vx = (b.X - a.X) / SCALE;
    const vy = (b.Y - a.Y) / SCALE;
    const l = Math.hypot(vx, vy);
    lengths[i] = l;
    length += l;
    dx[i] = l ? vx / l : 0;
    dy[i] = l ? vy / l : 0;
  }
  // junction[i] es la velocidad máxima al empezar el tramo i.
  const junction = new Float64Array(n + 1);
  for (let i = 1; i < n; i++) {
    const change = Math.max(Math.abs(dx[i] - dx[i - 1]), Math.abs(dy[i] - dy[i - 1]));
    junction[i] = change > 0 ? Math.min(speed, jerk / change) : speed;
  }
  junction[0] = junction[n] = Math.min(jerk, speed);
  for (let i = n - 1; i >= 0; i--) {
    junction[i] = Math.min(junction[i], Math.sqrt(junction[i + 1] ** 2 + 2 * acceleration * lengths[i]));
  }
  let seconds = 0;
  for (let i = 0; i < n; i++) {
    const from = junction[i];
    const to = Math.min(junction[i + 1], Math.sqrt(from * from + 2 * acceleration * lengths[i]));
    junction[i + 1] = to;
    const peak = Math.min(speed, Math.sqrt((from * from + to * to) / 2 + acceleration * lengths[i]));
    const ramps = (2 * peak * peak - from * from - to * to) / (2 * acceleration);
    seconds += (2 * peak - from - to) / acceleration + Math.max(0, lengths[i] - ramps) / peak;
  }
  return { length, seconds };
}
