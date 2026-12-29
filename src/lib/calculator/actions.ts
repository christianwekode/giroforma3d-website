"use server";

import { headers } from "next/headers";
import type { SliceOptions } from "../bambu/job";
import { sliceWithBambu } from "../bambu/slice";
import { getDb } from "../db/connect";
import { clientIp } from "../orders/access";
import { loadConfig } from "../pricing/load";
import { receiveForm, RequestError } from "../requests/receive";
import { sliceRequestSchema } from "../requests/schema";
import { CANNOT_CALCULATE, type SliceAnswer } from "./messages";

/** Lamina el archivo con Bambu Studio. Solo funciona si `LAMINADO` es "servidor". */
export async function sliceOnServer(form: FormData): Promise<SliceAnswer> {
  try {
    const config = await loadConfig();
    // Quien tenía la página abierta antes de desactivarlo lo calcula en su navegador.
    if (config.laminado !== "servidor") return { useLocal: true };
    const { data: options, file } = await receiveForm<SliceOptions>(form, sliceRequestSchema);
    if (!file) throw new RequestError("Falta el archivo 3D.");
    const ip = clientIp({ headers: await headers() });
    return { estimate: await sliceWithBambu(await getDb(), { file, options, ip }, config) };
  } catch (error) {
    if (error instanceof RequestError) return { problem: error.message };
    console.error("No se ha podido laminar en el servidor:", error);
    return { problem: CANNOT_CALCULATE };
  }
}
