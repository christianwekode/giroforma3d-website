import { createHash } from "node:crypto";
import type { Queries } from "../db/connect";
import { formatOf } from "../files";
import { copiesPerBed, layOut } from "../mesh/layout";
import { readPieces } from "../mesh/read";
import { limitRequests } from "../orders/access";
import type { Estimate } from "../orders/types";
import type { Config } from "../pricing/config";
import { ENGINE_VERSION, findEngine, type Engine } from "./engine";
import { JOB_ARGS, jobFiles, jobSettings, readResult, type BedResult, type SliceOptions } from "./job";

/** Súbelo si cambia la forma de leer o colocar las piezas, para no reutilizar resultados anteriores. */
const LAYOUT_VERSION = 2;
const MAX_PER_HOUR = 60;
const TOO_MANY =
  "Has hecho muchos cálculos seguidos. Vuelve a intentarlo dentro de una hora o envíanos la solicitud y lo revisamos a mano.";

interface SliceRequest {
  file: { filename: string; content: Buffer };
  options: SliceOptions;
  /** Quién lo pide, para limitar cuántos cálculos hace. */
  ip: string;
}

/** Lamina el archivo con Bambu Studio. Los resultados se guardan: repetir un cálculo es inmediato. */
export async function sliceWithBambu(
  db: Queries,
  { file, options, ip }: SliceRequest,
  { impresora }: Config,
  engine: Engine = findEngine(),
): Promise<Estimate> {
  const settings = jobSettings(options, impresora.soportes);
  const key = createHash("sha256")
    .update(JSON.stringify([ENGINE_VERSION, LAYOUT_VERSION, JOB_ARGS, settings, impresora.volumenMm, formatOf(file.filename)]))
    .update(file.content)
    .digest("hex");

  const [saved] = await db.query<{ estimate: Estimate }>("select estimate from slices where key = $1", [key]);
  const { preparation, ...estimate } = saved?.estimate ?? (await calculate());
  const real = (seconds: number) => Math.round(seconds * impresora.factorTiempo);
  return {
    ...estimate,
    seconds: real(estimate.seconds),
    preparation: preparation && { ...preparation, seconds: real(preparation.seconds) },
  };

  async function calculate(): Promise<Estimate> {
    await limitRequests(db, `slice:${ip}`, MAX_PER_HOUR, 60, TOO_MANY);
    const { buffer, byteOffset, byteLength } = file.content;
    const copy = buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer;
    const { beds, fits } = layOut(await readPieces(file.filename, copy), impresora.volumenMm);
    if (!fits) throw new Error("Alguna pieza no cabe en la impresora");
    const results = (await engine(beds.map((bed) => jobFiles(bed, settings)))).map(readResult);
    const sum = (key: keyof BedResult) => results.reduce((total, bed) => total + bed[key], 0);
    const total: Estimate = {
      grams: sum("grams"),
      supportGrams: sum("supportGrams"),
      seconds: sum("seconds"),
      preparation: {
        seconds: sum("preparationSeconds"),
        // Si ya hacen falta varias tandas para una unidad, cada unidad lleva las suyas.
        perBed: beds.length === 1 ? copiesPerBed(beds[0], impresora.volumenMm) : 1,
      },
    };
    await db.query("insert into slices (key, estimate) values ($1, $2) on conflict (key) do nothing", [key, total]);
    return total;
  }
}
