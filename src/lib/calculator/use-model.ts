"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { rejectReason } from "../files";
import { fits, type ModelInfo } from "../mesh/measure";
import { FINISHES, type FinishId, type MaterialId } from "../options";
import type { Pricing } from "../pricing/config";
import type { SliceEstimate, Triangles } from "../slicer/types";
import type { WorkerRequest, WorkerResponse } from "./messages";

export interface OpenModel {
  file: File;
  triangles: Triangles;
  info: ModelInfo;
  /** Si es `false` no se calcula el precio: hay que verlo a mano. */
  fits: boolean;
}

export type ModelState =
  | { status: "empty" }
  | { status: "reading"; name: string }
  | { status: "error"; reason: string }
  | { status: "ready"; model: OpenModel };

type EstimateRequest = Extract<WorkerRequest, { type: "estimate" }>;

interface Result {
  estimate?: SliceEstimate;
  failed: boolean;
  /** Avance del laminado, de 0 a 1, mientras se calcula. */
  progress?: number;
}

const UNREADABLE = "Comprueba que se abre bien en tu programa y que no está vacío.";

/** Abre el archivo y mantiene al día el tiempo y el peso según las opciones elegidas. */
export function useModel(options: { material: MaterialId; finish: FinishId; infill: number }, pricing: Pricing) {
  const [state, setState] = useState<ModelState>({ status: "empty" });
  const [result, setResult] = useState<Result>({ failed: false });
  const worker = useRef<Worker | null>(null);
  const running = useRef<EstimateRequest | null>(null);
  const waiting = useRef<EstimateRequest | null>(null);
  const nextId = useRef(0);
  const latest = useRef<SliceEstimate>(undefined);
  const listeners = useRef<((estimate?: SliceEstimate) => void)[]>([]);

  const settle = useCallback((estimate?: SliceEstimate) => {
    latest.current = estimate;
    for (const listener of listeners.current.splice(0)) listener(estimate);
  }, []);

  /** Espera al cálculo en marcha. Devuelve `undefined` si no se ha podido calcular. */
  const finalEstimate = useCallback(
    () =>
      running.current
        ? new Promise<SliceEstimate | undefined>((resolve) => listeners.current.push(resolve))
        : Promise.resolve(latest.current),
    [],
  );

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = running.current = waiting.current = null;
    settle();
  }, [settle]);

  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    stop();
    setState({ status: "empty" });
    setResult({ failed: false });
  }, [stop]);

  const open = useCallback(
    async (file: File) => {
      stop();
      setResult({ failed: false });
      const reason = rejectReason(file.name, file.size);
      if (reason) return setState({ status: "error", reason });
      setState({ status: "reading", name: file.name });

      const current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.current = current;
      const fail = () => worker.current === current && setState({ status: "error", reason: UNREADABLE });
      current.onerror = fail;
      current.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        switch (data.type) {
          case "opened":
            setState({
              status: "ready",
              model: {
                file,
                triangles: data.triangles,
                info: data.info,
                fits: fits(data.info.size, pricing.buildVolume),
              },
            });
            break;
          case "unreadable":
            fail();
            break;
          case "progress":
            setResult((previous) => ({ ...previous, progress: data.fraction }));
            break;
          case "estimated":
          case "failed":
            running.current = waiting.current;
            waiting.current = null;
            if (running.current) current.postMessage(running.current);
            else settle(data.type === "estimated" ? data.estimate : undefined);
            setResult((previous) => ({
              estimate: data.type === "estimated" ? data.estimate : previous.estimate,
              failed: data.type === "failed",
              progress: running.current ? previous.progress : undefined,
            }));
            break;
        }
      };
      try {
        const buffer = await file.arrayBuffer();
        if (worker.current === current) current.postMessage({ type: "open", name: file.name, buffer }, [buffer]);
      } catch {
        fail();
      }
    },
    [pricing.buildVolume, settle, stop],
  );

  const model = state.status === "ready" ? state.model : undefined;
  const { material, finish, infill } = options;

  useEffect(() => {
    if (!model?.fits || !worker.current) return;
    const request: EstimateRequest = {
      type: "estimate",
      id: nextId.current++,
      infill,
      print: FINISHES[finish].print,
      printer: pricing.printer,
      material: pricing.materials[material].profile,
    };
    // Si aún está calculando, solo interesa la última opción elegida.
    if (running.current) waiting.current = request;
    else {
      running.current = request;
      worker.current.postMessage(request);
    }
  }, [model, material, finish, infill, pricing]);

  return { state, open, reset, finalEstimate, ...result };
}
