import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fits, measure } from "@/lib/mesh/measure";
import { readModel } from "@/lib/mesh/read";
import { parse3mf } from "@/lib/mesh/threemf";
import { box } from "./shapes";

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const file = (name: string) => {
  const data = readFileSync(new URL(`./files/${name}`, import.meta.url));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length) as ArrayBuffer;
};

const VERTICES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 10 : 0, i & 2 ? 20 : 0, i & 4 ? 30 : 0]);
const FACES = [
  [0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4],
  [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5],
];

describe("lectura de archivos", () => {
  it("lee un STL binario", async () => {
    const { info } = await readModel("cubo20.stl", file("cubo20.stl"));
    expect(info.size).toEqual([20, 20, 20]);
    expect(info.volume).toBeCloseTo(8000, 0);
  });

  it("lee un STL de texto", async () => {
    const facets = FACES.map(
      (face) => `facet normal 0 0 0\nouter loop\n${face.map((i) => `vertex ${VERTICES[i].join(" ")}`).join("\n")}\nendloop\nendfacet`,
    );
    const { info } = await readModel("CAJA.STL", bytes(`solid caja\n${facets.join("\n")}\nendsolid caja`));
    expect(info.size).toEqual([10, 20, 30]);
    expect(info.volume).toBeCloseTo(6000, 3);
  });

  it("lee un OBJ con cuadriláteros, normales e índices negativos", async () => {
    const vertices = VERTICES.map((vertex) => `v ${vertex.join(" ")}`).join("\r\n");
    const faces = "f 1//1 3//1 4//1 2//1\nf 5 6 8 7\nf 1 2 6 5\nf 3 7 8 4\nf -8 -4 -2 -6\nf 2 4 8 6";
    const { info } = await readModel("caja.obj", bytes(`# caja\n${vertices}\n${faces}\n`));
    expect(info.size).toEqual([10, 20, 30]);
    expect(info.volume).toBeCloseTo(6000, 3);
  });

  it("lee un STEP", async () => {
    const { info } = await readModel("cubo.step", file("cubo.step"));
    expect(info.size.every((mm) => mm > 0)).toBe(true);
    expect(info.volume).toBeCloseTo(info.size[0] * info.size[1] * info.size[2], 0);
  });

  const mesh = `<mesh><vertices>${VERTICES.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}" />`).join("")}</vertices><triangles>${FACES.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh>`;
  const threemf = (files: Record<string, string>) =>
    zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))).buffer as ArrayBuffer;

  it("lee un 3MF en centímetros con la pieza girada y desplazada", () => {
    const triangles = parse3mf(
      threemf({
        "3D/3dmodel.model": `<?xml version="1.0"?><model unit="centimeter"><resources><object id="1" type="model">${mesh}</object></resources><build><item objectid="1" transform="0 1 0 -1 0 0 0 0 1 5 5 0"/></build></model>`,
      }),
    );
    const info = measure(triangles);
    expect(info.size.map(Math.round)).toEqual([200, 100, 300]);
  });

  it("lee un 3MF de Bambu Studio, con la pieza en otro archivo y objetos que no se imprimen", () => {
    const triangles = parse3mf(
      threemf({
        "3D/3dmodel.model": `<model unit="millimeter" xmlns:p="x"><resources><object id="2" p:UUID="a" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/></components></object></resources><build p:UUID="b"><item objectid="2" transform="1 0 0 0 1 0 0 0 1 90 90 0" printable="1"/><item objectid="2" printable="0"/></build></model>`,
        "3D/Objects/object_1.model": `<model unit="millimeter"><resources><object id="1" type="model">${mesh}</object></resources><build/></model>`,
        "Metadata/plate_1.png": "no es un modelo",
      }),
    );
    const info = measure(triangles);
    expect(info.size).toEqual([20, 20, 30]);
    expect(triangles.length).toBe(12 * 9);
  });

  it("rechaza archivos rotos o sin volumen", async () => {
    await expect(readModel("roto.stl", bytes("esto no es un modelo"))).rejects.toThrow();
    await expect(readModel("roto.3mf", bytes("esto no es un zip"))).rejects.toThrow();
    await expect(readModel("plano.obj", bytes("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3"))).rejects.toThrow();
    await expect(readModel("roto.step", bytes("esto no es un step"))).rejects.toThrow();
  });
});

describe("medidas", () => {
  it("calcula el volumen aunque la pieza esté lejos del origen", () => {
    expect(measure(box(10, 10, 10, [5000, 5000, 5000])).volume).toBeCloseTo(1000, 0);
  });

  it("sabe si la pieza cabe tumbándola", () => {
    expect(fits([10, 20, 200], [180, 180, 180])).toBe(false);
    expect(fits([10, 20, 200], [250, 100, 100])).toBe(true);
    expect(fits([180, 180, 180], [180, 180, 180])).toBe(true);
  });
});
