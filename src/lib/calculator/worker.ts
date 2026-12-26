import { layOut } from "../mesh/layout";
import { readPieces } from "../mesh/read";
import { addUp, estimate } from "../slicer/estimate";
import { sliceLayers, type Layer } from "../slicer/layers";
import type { Triangles } from "../slicer/types";
import type { WorkerRequest, WorkerResponse } from "./messages";

/** Lee y lamina el modelo fuera del hilo principal, para que la página no se quede parada. */

const STEP_WASM = new URL("occt-import-js/dist/occt-import-js.wasm", import.meta.url).href;

let beds: Triangles[] = [];
/** Las capas dependen del acabado, pero no del relleno ni del material: cambiar esos es instantáneo. */
const sliced = new Map<number, Layer[][]>();

const send = (message: WorkerResponse, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(message, transfer);

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === "open") {
    try {
      const layout = layOut(await readPieces(data.name, data.buffer, STEP_WASM), data.buildVolume);
      beds = layout.beds;
      const copies = beds.map((bed) => bed.slice());
      send(
        { type: "opened", layout: { ...layout, beds: copies } },
        copies.map((copy) => copy.buffer),
      );
    } catch (error) {
      console.warn("No se ha podido leer el archivo:", error);
      send({ type: "unreadable" });
    }
    return;
  }

  const { id, infill, print, printer, material } = data;
  try {
    if (!beds.length) throw new Error("Todavía no hay modelo");
    let layers = sliced.get(print.layerHeight);
    if (!layers) {
      send({ type: "progress", id, fraction: 0 });
      layers = beds.map((bed, i) =>
        sliceLayers(bed, print, printer, (fraction) =>
          send({ type: "progress", id, fraction: (i + fraction) / beds.length }),
        ),
      );
      sliced.set(print.layerHeight, layers);
    }
    const estimates = layers.map((bed) => estimate(bed, infill, print, printer, material));
    send({ type: "estimated", id, estimate: addUp(estimates) });
  } catch (error) {
    console.warn("No se ha podido laminar el modelo:", error);
    send({ type: "failed", id });
  }
};
