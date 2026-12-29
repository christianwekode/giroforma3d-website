import { unstable_isUnrecognizedActionError as isFromOldVersion } from "next/navigation";
import type { SliceOptions } from "../bambu/job";
import { MAX_UPLOAD_BYTES } from "../files";
import type { Estimate } from "../orders/types";
import { attach, NO_CONNECTION, TOO_HEAVY } from "../requests/send";
import { sliceOnServer } from "./actions";
import type { SliceAnswer } from "./messages";
import type { Outcome } from "./queue";

/** Lo que se espera antes de pedir otro cálculo, por si siguen cambiando las opciones. */
const PAUSE_MS = 500;

/**
 * Pide al servidor que lamine el archivo y recuerda lo que ya ha respondido. La función que devuelve da
 * `undefined` si el servidor ya no lamina y hay que hacerlo en el navegador.
 */
export function serverSlicer(file: File, onStart: () => void) {
  const known = new Map<string, Estimate>();
  let used = false;

  return async (options: SliceOptions, outdated: () => boolean): Promise<Outcome | undefined> => {
    const key = JSON.stringify([options.material, options.finish, options.infill]);
    if (known.has(key)) return { estimate: known.get(key) };
    onStart();
    if (used) {
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      if (outdated()) return {};
    }
    used = true;
    const answer = await ask(file, options);
    if ("useLocal" in answer) return undefined;
    if ("estimate" in answer) known.set(key, answer.estimate);
    return answer;
  };
}

async function ask(file: File, { material, finish, infill }: SliceOptions): Promise<SliceAnswer> {
  try {
    const form = new FormData();
    form.set("datos", JSON.stringify({ material, finish, infill }));
    if ((await attach(form, file)) > MAX_UPLOAD_BYTES) return { problem: TOO_HEAVY };
    return await sliceOnServer(form);
  } catch (error) {
    // Se ha publicado otra versión de la web con esta página abierta, por ejemplo al cambiar `LAMINADO`.
    if (isFromOldVersion(error)) return { useLocal: true };
    console.warn("No se ha podido pedir el laminado al servidor:", error);
    return { problem: NO_CONNECTION };
  }
}
