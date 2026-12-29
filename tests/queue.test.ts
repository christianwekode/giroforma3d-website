import { describe, expect, it } from "vitest";
import type { SliceOptions } from "@/lib/bambu/job";
import { EstimateQueue, type Outcome } from "@/lib/calculator/queue";

const at = (infill: number): SliceOptions => ({ material: "PLA", finish: "estandar", infill });
const weighing = (grams: number): Outcome => ({ estimate: { grams, supportGrams: 0, seconds: 1 } });

function setup() {
  const asked: number[] = [];
  const answers: ((outcome: Outcome) => void)[] = [];
  const outcomes: [number | undefined, boolean][] = [];
  const queue = new EstimateQueue(
    ({ infill }) => {
      asked.push(infill);
      return new Promise((resolve) => answers.push(resolve));
    },
    (outcome, busy) => outcomes.push([outcome.estimate?.grams, busy]),
  );
  const answer = async (outcome: Outcome) => {
    answers.shift()!(outcome);
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { queue, asked, outcomes, answer };
}

describe("cola de cálculos", () => {
  it("se salta las opciones intermedias y espera a las últimas", async () => {
    const { queue, asked, outcomes, answer } = setup();
    for (const infill of [20, 30, 40, 50]) void queue.add(at(infill));
    const final = queue.final();
    await answer(weighing(20));
    await answer(weighing(50));
    expect(asked).toEqual([20, 50]);
    expect(outcomes).toEqual([[20, true], [50, false]]);
    expect((await final)?.grams).toBe(50);
    expect((await queue.final())?.grams).toBe(50);
  });

  it("no da por bueno el cálculo anterior si el último falla", async () => {
    const { queue, answer } = setup();
    void queue.add(at(20));
    await answer(weighing(20));
    void queue.add(at(30));
    const final = queue.final();
    await answer({ problem: "no se puede" });
    expect(await final).toBeUndefined();
  });

  it("al cerrar el archivo ignora lo que llegue tarde", async () => {
    const { queue, outcomes, answer } = setup();
    void queue.add(at(20));
    const final = queue.final();
    queue.stop();
    expect(await final).toBeUndefined();
    await answer(weighing(20));
    expect(outcomes).toEqual([]);
  });
});
