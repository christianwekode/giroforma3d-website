import { createClient } from "@vercel/global-config";
import { buildConfig, toPricing, type Config, type Pricing } from "./config";

const REMOTE_KEY = "precios";

/** Lee la configuración actual. Solo para el servidor. */
export async function loadConfig(): Promise<Config> {
  return buildConfig(process.env, await readRemote());
}

export async function loadPricing(): Promise<Pricing> {
  return toPricing(await loadConfig());
}

async function readRemote(): Promise<unknown> {
  const connection = process.env.GLOBAL_CONFIG || process.env.EDGE_CONFIG;
  if (!connection) return undefined;
  try {
    return await createClient(connection).get(REMOTE_KEY);
  } catch (error) {
    console.error("No se ha podido leer Global Config, se usan las variables de entorno:", error);
    return undefined;
  }
}
