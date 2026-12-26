import type { Layout } from "../mesh/layout";
import type { Size } from "../mesh/measure";
import type { MaterialProfile, PrinterProfile, PrintProfile, SliceEstimate } from "../slicer/types";

/** Lo que se le pide al worker. */
export type WorkerRequest =
  | { type: "open"; name: string; buffer: ArrayBuffer; buildVolume: Size }
  | {
      type: "estimate";
      id: number;
      infill: number;
      print: PrintProfile;
      printer: PrinterProfile;
      material: MaterialProfile;
    };

/** Lo que responde. */
export type WorkerResponse =
  | { type: "opened"; layout: Layout }
  | { type: "unreadable" }
  | { type: "progress"; id: number; fraction: number }
  | { type: "estimated"; id: number; estimate: SliceEstimate }
  | { type: "failed"; id: number };
