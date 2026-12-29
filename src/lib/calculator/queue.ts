import type { SliceOptions } from "../bambu/job";
import type { Estimate } from "../orders/types";

export interface Outcome {
  estimate?: Estimate;
  /** Por qué no se ha podido calcular. */
  problem?: string;
}

/** Calcula con unas opciones. `outdated` avisa de que ya se han elegido otras. */
export type Compute = (options: SliceOptions, outdated: () => boolean) => Promise<Outcome>;

/** Hace un cálculo cada vez. Mientras uno está en marcha, solo recuerda las últimas opciones elegidas. */
export class EstimateQueue {
  private waiting?: SliceOptions;
  private busy = false;
  private stopped = false;
  private last?: Estimate;
  private listeners: ((estimate?: Estimate) => void)[] = [];

  constructor(
    private readonly compute: Compute,
    private readonly onOutcome: (outcome: Outcome, busy: boolean) => void,
  ) {}

  async add(options: SliceOptions) {
    this.waiting = options;
    if (this.busy) return;
    this.busy = true;
    let outcome: Outcome = {};
    while (this.waiting) {
      const next = this.waiting;
      this.waiting = undefined;
      outcome = await this.compute(next, () => this.waiting !== undefined);
      if (this.stopped) return;
      this.onOutcome(outcome, this.waiting !== undefined);
    }
    this.busy = false;
    this.settle(outcome.estimate);
  }

  /** Espera al cálculo en marcha. Devuelve `undefined` si no se ha podido calcular. */
  final(): Promise<Estimate | undefined> {
    return this.busy ? new Promise((resolve) => this.listeners.push(resolve)) : Promise.resolve(this.last);
  }

  stop() {
    this.stopped = true;
    this.waiting = undefined;
    this.settle(undefined);
  }

  private settle(estimate?: Estimate) {
    this.last = estimate;
    for (const listener of this.listeners.splice(0)) listener(estimate);
  }
}
