"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SliceOptions } from "../bambu/job";
import { rejectReason } from "../files";
import type { Layout } from "../mesh/layout";
import { FINISHES } from "../options";
import type { Pricing } from "../pricing/config";
import { CANNOT_CALCULATE, type WorkerRequest, type WorkerResponse } from "./messages";
import { EstimateQueue, type Outcome } from "./queue";
import { serverSlicer } from "./server-slicer";

export interface OpenModel extends Layout {
  file: File;
}

export type ModelState =
  | { status: "empty" }
  | { status: "reading"; name: string }
  | { status: "error"; reason: string }
  | { status: "ready"; model: OpenModel };

interface Result extends Outcome {
  /** Avance mientras se calcula, de 0 a 1. Es `null` si no se sabe, porque lo hace el servidor. */
  progress?: number | null;
}

const UNREADABLE = "Comprueba que se abre bien en tu programa y que no está vacío.";

/** Abre el archivo y mantiene al día el tiempo y el peso según las opciones elegidas. */
export function useModel({ material, finish, infill }: SliceOptions, pricing: Pricing) {
  const [state, setState] = useState<ModelState>({ status: "empty" });
  const [result, setResult] = useState<Result>({});
  const worker = useRef<Worker | null>(null);
  const queue = useRef<EstimateQueue | null>(null);

  const stop = useCallback(() => {
    worker.current?.terminate();
    queue.current?.stop();
    worker.current = queue.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    stop();
    setState({ status: "empty" });
    setResult({});
  }, [stop]);

  const open = useCallback(
    async (file: File) => {
      stop();
      setResult({});
      const reason = rejectReason(file.name, file.size);
      if (reason) return setState({ status: "error", reason });
      setState({ status: "reading", name: file.name });

      const current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.current = current;
      const fail = () => worker.current === current && setState({ status: "error", reason: UNREADABLE });
      let answer: (outcome: Outcome) => void = () => {};

      const sliceHere = (options: SliceOptions) =>
        new Promise<Outcome>((resolve) => {
          answer = resolve;
          const request: WorkerRequest = {
            type: "estimate",
            infill: options.infill,
            print: FINISHES[options.finish].print,
            printer: pricing.printer,
            material: pricing.materials[options.material].profile,
          };
          current.postMessage(request);
        });
      const sliceThere = serverSlicer(file, () =>
        setResult(({ estimate }) => ({ estimate, progress: null })),
      );
      let onServer = pricing.serverSlicing;

      queue.current = new EstimateQueue(
        async (options, outdated) => {
          const outcome = onServer ? await sliceThere(options, outdated) : undefined;
          onServer = outcome !== undefined;
          return outcome ?? sliceHere(options);
        },
        ({ estimate, problem }, busy) =>
          setResult((previous) => ({
            estimate: estimate ?? previous.estimate,
            problem,
            progress: busy ? previous.progress : undefined,
          })),
      );

      current.onerror = fail;
      current.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        switch (data.type) {
          case "opened":
            setState({ status: "ready", model: { file, ...data.layout } });
            break;
          case "unreadable":
            fail();
            break;
          case "progress":
            setResult((previous) => ({ ...previous, progress: data.fraction }));
            break;
          case "estimated":
            answer({ estimate: data.estimate });
            break;
          case "failed":
            answer({ problem: CANNOT_CALCULATE });
            break;
        }
      };
      try {
        const buffer = await file.arrayBuffer();
        const request: WorkerRequest = { type: "open", name: file.name, buffer, buildVolume: pricing.buildVolume };
        if (worker.current === current) current.postMessage(request, [buffer]);
      } catch {
        fail();
      }
    },
    [pricing, stop],
  );

  const fits = state.status === "ready" && state.model.fits;
  const model = state.status === "ready" ? state.model : undefined;

  const calculate = useCallback(() => void queue.current?.add({ material, finish, infill }), [material, finish, infill]);

  useEffect(() => {
    if (model && fits) calculate();
  }, [model, fits, calculate]);

  /** Espera al cálculo en marcha. Devuelve `undefined` si no se ha podido calcular. */
  const finalEstimate = useCallback(async () => queue.current?.final(), []);

  // Un fallo del servidor puede ser pasajero. En el navegador, repetirlo daría lo mismo.
  return { state, open, reset, finalEstimate, retry: pricing.serverSlicing ? calculate : undefined, ...result };
}
