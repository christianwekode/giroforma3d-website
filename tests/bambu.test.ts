import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION, findEngine, type Engine } from "@/lib/bambu/engine";
import { jobFiles, jobSettings, readResult, writeStl, type JobFiles, type SliceOptions } from "@/lib/bambu/job";
import { sliceWithBambu } from "@/lib/bambu/slice";
import type { Db } from "@/lib/db/connect";
import { openLocal } from "@/lib/db/local";
import { parseStl } from "@/lib/mesh/stl";
import { buildConfig } from "@/lib/pricing/config";
import { box } from "./shapes";

const options: SliceOptions = { material: "PLA", finish: "estandar", infill: 20 };
const config = buildConfig({ LAMINADO: "servidor" });
const result = (seconds = 600, model = 9, all = 10, preparation = 420) =>
  Buffer.from(
    JSON.stringify({
      return_code: 0,
      sliced_plates: [{ main_predication: seconds, total_predication: seconds + preparation, filaments: [{ main_used_g: model, total_used_g: all }] }],
    }),
  );
const stlFile = (size: number, name = "pieza.stl") => ({
  filename: name,
  content: writeStl(box(size, size, size), [0, 0]),
});

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("trabajo para Bambu Studio", () => {
  it("centra la pieza en la base y la apoya", () => {
    const moved = box(20, 30, 40).map((value, i) => value + [-500, 80, 12][i % 3]);
    const files = jobFiles(moved, jobSettings(options, true));
    const stl = files["model.stl"];
    const triangles = parseStl(stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.length) as ArrayBuffer);
    const axis = (n: number) => Array.from(triangles).filter((_, i) => i % 3 === n);
    expect([Math.min(...axis(0)), Math.max(...axis(0))]).toEqual([118, 138]);
    expect([Math.min(...axis(1)), Math.max(...axis(1))]).toEqual([113, 143]);
    expect([Math.min(...axis(2)), Math.max(...axis(2))]).toEqual([0, 40]);
  });

  it("escribe STL que Bambu Studio no confunde con texto", () => {
    const start = writeStl(box(250, 250, 3), [128, 128]).subarray(84, 84 + 128);
    expect(start.some((byte) => byte > 127)).toBe(true);
  });

  it("usa los perfiles de la P2S con las opciones elegidas", () => {
    expect(jobSettings({ material: "PETG", finish: "fino", infill: 35 }, true)).toMatchObject({
      machine: { name: "Bambu Lab P2S 0.4 nozzle" },
      filament: { name: "Bambu PETG Basic @BBL P2S 0.4 nozzle" },
      process: { layer_height: "0.12", sparse_infill_density: "35%", sparse_infill_pattern: "gyroid", enable_support: "1" },
    });
    expect(jobSettings({ ...options, infill: 100 }, false).process).toMatchObject({
      layer_height: "0.2",
      sparse_infill_pattern: "zig-zag",
      enable_support: "0",
    });
  });

  it("lee el resultado y explica los fallos", () => {
    expect(readResult(result(600, 9, 10))).toEqual({ seconds: 600, preparationSeconds: 420, grams: 10, supportGrams: 1 });
    expect(() => readResult(undefined)).toThrow(/no ha terminado/);
    expect(() => readResult(Buffer.from('{"return_code":-50,"error_string":"vacío"}'))).toThrow(/vacío.*-50/);
    expect(() => readResult(result(0, 0, 0, 0))).toThrow(/resultado vacío/);
  });

  it("usa la misma versión que la imagen", () => {
    const dockerfile = readFileSync(new URL("../laminador/Dockerfile", import.meta.url), "utf8");
    expect(dockerfile).toContain(`/download/v0${ENGINE_VERSION}/`);
  });
});

describe("laminar en el servidor", () => {
  let db: Db;
  let jobs: JobFiles[][] = [];
  const engine: Engine = async (list) => {
    jobs.push(list);
    return list.map(() => result());
  };
  beforeAll(async () => {
    db = await openLocal("memory://");
  });
  beforeEach(async () => {
    jobs = [];
    await db.query("delete from slices");
    await db.query("delete from attempts");
  });

  it("guarda el resultado y no repite el mismo cálculo", async () => {
    const request = { file: stlFile(20), options, ip: "1" };
    // Cubos de 20 mm con 5 mm entre ellos: caben 10 por fila y 10 filas.
    const expected = { seconds: 600, grams: 10, supportGrams: 1, preparation: { seconds: 420, perBed: 100 } };
    expect(await sliceWithBambu(db, request, config, engine)).toEqual(expected);
    expect(await sliceWithBambu(db, request, config, engine)).toEqual(expected);
    expect(jobs).toHaveLength(1);

    await sliceWithBambu(db, { ...request, options: { ...options, infill: 21 } }, config, engine);
    await sliceWithBambu(db, { ...request, file: stlFile(21) }, config, engine);
    expect(jobs).toHaveLength(3);
  });

  it("aplica el factor de tiempo sobre lo que dice Bambu Studio", async () => {
    const request = { file: stlFile(20), options, ip: "1" };
    await sliceWithBambu(db, request, config, engine);
    const slower = buildConfig({ LAMINADO: "servidor", FACTOR_TIEMPO: "1.1" });
    expect(await sliceWithBambu(db, request, slower, engine)).toMatchObject({ seconds: 660, preparation: { seconds: 462 } });
    expect(jobs).toHaveLength(1);
  });

  it("si el juego necesita varias tandas, cada juego lleva las suyas", async () => {
    const four = [0, 1, 2, 3].map((i) => box(200, 200, 5, [i * 300, 0, 0]));
    const content = writeStl(new Float32Array(four.flatMap((piece) => [...piece])), [0, 0]);
    const set = await sliceWithBambu(db, { file: { filename: "juego.stl", content }, options, ip: "1" }, config, engine);
    expect(jobs[0]).toHaveLength(4);
    expect(set).toMatchObject({ seconds: 2400, grams: 40, preparation: { seconds: 1680, perBed: 1 } });
  });

  it("no guarda los fallos", async () => {
    const request = { file: stlFile(20), options, ip: "1" };
    await expect(sliceWithBambu(db, request, config, async () => [undefined])).rejects.toThrow(/no ha terminado/);
    expect((await sliceWithBambu(db, request, config, engine)).grams).toBe(10);
  });

  it("no lamina lo que no cabe en la impresora", async () => {
    await expect(sliceWithBambu(db, { file: stlFile(300), options, ip: "1" }, config, engine)).rejects.toThrow(/no cabe/);
    expect(jobs).toHaveLength(0);
  });

  it("corta a quien hace demasiados cálculos, pero le deja ver los que ya están hechos", async () => {
    const request = { file: stlFile(20), options, ip: "1" };
    await sliceWithBambu(db, request, config, engine);
    await db.query("update attempts set count = 60 where key = 'slice:1'");
    await expect(sliceWithBambu(db, { ...request, file: stlFile(22) }, config, engine)).rejects.toThrow(/muchos cálculos/);
    expect((await sliceWithBambu(db, request, config, engine)).grams).toBe(10);
    expect((await sliceWithBambu(db, { ...request, file: stlFile(22), ip: "2" }, config, engine)).grams).toBe(10);
  });
});

const sandbox = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@vercel/sandbox", () => ({ Sandbox: sandbox }));

describe("Vercel Sandbox", () => {
  const files = { "model.stl": Buffer.from("a"), "process.json": Buffer.from("{}") };
  const open = (exitCode = 0) => {
    const machine = {
      cwd: "/trabajo",
      writeFiles: vi.fn(async () => {}),
      runCommand: vi.fn(async () => ({ exitCode })),
      readFileToBuffer: vi.fn(async () => (exitCode ? null : result())),
      stop: vi.fn(async () => {}),
    };
    sandbox.create.mockResolvedValue(machine);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_REGION", "fra1");
    vi.stubEnv("BAMBU_STUDIO", "");
    return machine;
  };

  it("arranca un equipo sin internet, lamina cada tanda en su carpeta y lo para", async () => {
    const machine = open();
    const results = await findEngine()([files, files]);
    expect(results.map((content) => readResult(content).grams)).toEqual([10, 10]);
    expect(sandbox.create).toHaveBeenCalledWith(
      expect.objectContaining({ image: `laminador:${ENGINE_VERSION}`, networkPolicy: "deny-all", persistent: false, region: "fra1" }),
    );
    const paths = (machine.writeFiles.mock.calls as unknown as { path: string }[][][])[0][0].map((file) => file.path);
    expect(paths).toEqual(["/trabajo/0/model.stl", "/trabajo/0/process.json", "/trabajo/1/model.stl", "/trabajo/1/process.json"]);
    expect(machine.runCommand).toHaveBeenLastCalledWith(expect.objectContaining({ cwd: "/trabajo/1" }));
    expect(machine.stop).toHaveBeenCalledOnce();
  });

  it("para el equipo aunque algo falle", async () => {
    const machine = open(1);
    expect(await findEngine()([files])).toEqual([undefined]);
    expect(machine.stop).toHaveBeenCalledOnce();
    machine.runCommand.mockRejectedValue(new Error("sin conexión"));
    await expect(findEngine()([files])).rejects.toThrow("sin conexión");
    expect(machine.stop).toHaveBeenCalledTimes(2);
  });
});

/** Con el programa de verdad. Solo donde está instalado: `BAMBU_STUDIO=ruta pnpm test`. */
const program = process.env.BAMBU_STUDIO;
describe.runIf(program && existsSync(program))("Bambu Studio de verdad", () => {
  it("lamina un cubo y una pieza que ocupa toda la base", { timeout: 60_000 }, async () => {
    const settings = jobSettings(options, true);
    const [cube, plate] = await findEngine()([jobFiles(box(20, 20, 20), settings), jobFiles(box(256, 256, 2), settings)]);
    expect(readResult(cube).grams).toBeCloseTo(4, 0);
    expect(readResult(cube).seconds).toBeGreaterThan(400);
    expect(readResult(cube).preparationSeconds).toBeGreaterThan(300);
    expect(readResult(plate).grams).toBeGreaterThan(100);
  });
});
