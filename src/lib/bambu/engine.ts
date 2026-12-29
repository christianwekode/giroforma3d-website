import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { JOB_ARGS, RESULT_FILE, type JobFiles } from "./job";

/** Tiene que ser la misma que instala `laminador/Dockerfile`, que es también la etiqueta de la imagen. */
export const ENGINE_VERSION = "2.09.02.65";

/** Lamina varias tandas y devuelve el resultado de cada una, o `undefined` si no lo ha dejado escrito. */
export type Engine = (jobs: JobFiles[]) => Promise<(Buffer | undefined)[]>;

/** Las funciones de Vercel pueden durar 5 minutos. Esto deja margen para responder. */
const TIME_LIMIT = 240_000;
const STARTUP_LIMIT = 30_000;
/** Cada CPU trae 2 GB de memoria. Las piezas más grandes en acabado fino necesitan casi 4 GB. */
const CPUS = 4;
const MAC_APP = "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio";

/** Dónde se lamina: en Vercel Sandbox o, si hay un Bambu Studio en este mismo equipo, con él. */
export function findEngine(): Engine {
  const program = process.env.BAMBU_STUDIO || (!process.env.VERCEL && existsSync(MAC_APP) ? MAC_APP : undefined);
  return program ? localEngine(program) : sandboxEngine;
}

/**
 * Cada cálculo arranca un equipo nuevo, sin acceso a internet, que se borra al terminar: el archivo lo ha
 * subido cualquiera y no debe poder tocar nada más.
 */
const sandboxEngine: Engine = async (jobs) => {
  const { Sandbox } = await import("@vercel/sandbox");
  const until = Date.now() + TIME_LIMIT;
  const sandbox = await Sandbox.create({
    image: `laminador:${ENGINE_VERSION}`,
    // En la misma región que la web, para que los archivos no salgan de ella.
    region: process.env.VERCEL_REGION,
    resources: { vcpus: CPUS },
    networkPolicy: "deny-all",
    persistent: false,
    timeout: TIME_LIMIT + STARTUP_LIMIT,
  });
  try {
    const folder = (index: number) => `${sandbox.cwd}/${index}`;
    await sandbox.writeFiles(
      jobs.flatMap((files, i) =>
        Object.entries(files).map(([name, content]) => ({ path: `${folder(i)}/${name}`, content })),
      ),
    );
    const results: (Buffer | undefined)[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const command = await sandbox.runCommand({
        cmd: "/opt/bambu/bin/bambu-studio",
        args: JOB_ARGS,
        cwd: folder(i),
        env: { LD_LIBRARY_PATH: "/opt/bambu/bin", LC_ALL: "C", HOME: "/tmp" },
        timeoutMs: Math.max(1, until - Date.now()),
      });
      if (command.exitCode !== 0) console.warn(`Bambu Studio ha salido con el código ${command.exitCode}`);
      results.push((await sandbox.readFileToBuffer({ path: `${folder(i)}/${RESULT_FILE}` })) ?? undefined);
    }
    return results;
  } finally {
    await sandbox.stop().catch((error) => console.error("No se ha podido parar el equipo de laminado:", error));
  }
};

const run = promisify(execFile);

/** Usa el programa instalado en este equipo. */
export const localEngine =
  (program: string): Engine =>
  async (jobs) => {
    const until = Date.now() + TIME_LIMIT;
    const root = await mkdtemp(join(tmpdir(), "laminado-"));
    try {
      const results: (Buffer | undefined)[] = [];
      for (const [i, files] of jobs.entries()) {
        const folder = join(root, String(i));
        await mkdir(folder);
        await Promise.all(Object.entries(files).map(([name, content]) => writeFile(join(folder, name), content)));
        const options = { cwd: folder, timeout: Math.max(1, until - Date.now()), maxBuffer: 64 * 1024 * 1024 };
        await run(program, JOB_ARGS, options).catch((error) =>
          console.warn(
            `Bambu Studio ha salido con el código ${error.code ?? error.signal}. Comprueba que tienes la versión ${ENGINE_VERSION}.`,
          ),
        );
        results.push(await readFile(join(folder, RESULT_FILE)).catch(() => undefined));
      }
      return results;
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  };
