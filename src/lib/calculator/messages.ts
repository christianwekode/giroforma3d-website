import type { Layout } from "../mesh/layout";
import type { Size } from "../mesh/measure";
import type { Estimate } from "../orders/types";
import type { MaterialProfile, PrinterProfile, PrintProfile, SliceEstimate } from "../slicer/types";

/** Lo que se le pide al worker. */
export type WorkerRequest =
  | { type: "open"; name: string; buffer: ArrayBuffer; buildVolume: Size }
  | {
      type: "estimate";
      infill: number;
      print: PrintProfile;
      printer: PrinterProfile;
      material: MaterialProfile;
    };

/** Lo que responde. */
export type WorkerResponse =
  | { type: "opened"; layout: Layout }
  | { type: "unreadable" }
  | { type: "progress"; fraction: number }
  | { type: "estimated"; estimate: SliceEstimate }
  | { type: "failed" };

/** Lo que responde el servidor cuando es él quien lamina. */
export type SliceAnswer =
  | { estimate: Estimate }
  | { problem: string }
  /** El servidor ya no lamina: hay que calcularlo en el navegador. */
  | { useLocal: true };

export const CANNOT_CALCULATE = "No hemos podido calcular este modelo. Envíanos la solicitud y lo revisamos a mano.";
