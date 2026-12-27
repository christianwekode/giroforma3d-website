"use client";

import { useEffect, useState } from "react";
import type { Size } from "../mesh/measure";
import type { Triangles } from "../slicer/types";
import type { WorkerRequest, WorkerResponse } from "./messages";

interface StoredModel {
  beds?: Triangles[];
  failed: boolean;
}

/** Descarga un modelo ya enviado y lo prepara para el visor. */
export function useStoredModel(url: string, name: string, buildVolume: Size): StoredModel {
  const [model, setModel] = useState<StoredModel>({ failed: false });

  useEffect(() => {
    const abort = new AbortController();
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const fail = () => !abort.signal.aborted && setModel({ failed: true });
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === "opened") setModel({ beds: data.layout.beds, failed: false });
      else fail();
      worker.terminate();
    };
    fetch(url, { signal: abort.signal })
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
      .then((buffer) => {
        const request: WorkerRequest = { type: "open", name, buffer, buildVolume };
        worker.postMessage(request, [buffer]);
      })
      .catch(fail);
    return () => {
      abort.abort();
      worker.terminate();
    };
  }, [url, name, buildVolume]);

  return model;
}
