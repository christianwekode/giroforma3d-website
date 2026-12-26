import { readModel } from "../mesh/read";
import { estimate } from "../slicer/estimate";
import { sliceLayers, type Layer } from "../slicer/layers";
import type { Triangles } from "../slicer/types";
import type { WorkerRequest, WorkerResponse } from "./messages";

/** Lee y lamina el modelo fuera del hilo principal, para que la página no se quede parada. */

const STEP_WASM = new URL("occt-import-js/dist/occt-import-js.wasm", import.meta.url).href;

let model: Triangles | undefined;
/** Las capas dependen del acabado, pero no del relleno ni del material: cambiar esos es instantáneo. */
const sliced = new Map<number, Layer[]>();

const send = (message: WorkerResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(message, transfer);

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === "open") {
    try {
      const { triangles, info } = await readModel(data.name, data.buffer, STEP_WASM);
      model = triangles;
      const copy = triangles.slice();
      send({ type: "opened", triangles: copy, info }, [copy.buffer]);
    } catch (error) {
      console.warn("No se ha podido leer el archivo:", error);
      send({ type: "unreadable" });
    }
    return;
  }

  const { id, infill, print, printer, material } = data;
  try {
    if (!model) throw new Error("Todavía no hay modelo");
    let layers = sliced.get(print.layerHeight);
    if (!layers) {
      layers = sliceLayers(model, print, printer, (fraction) => send({ type: "progress", id, fraction }));
      sliced.set(print.layerHeight, layers);
    }
    send({ type: "estimated", id, estimate: estimate(layers, infill, print, printer, material) });
  } catch (error) {
    console.warn("No se ha podido laminar el modelo:", error);
    send({ type: "failed", id });
  }
};
