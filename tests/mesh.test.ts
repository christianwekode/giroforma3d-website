import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { layOut } from "@/lib/mesh/layout";
import { boundsOf, fits, volumeOf, type Size } from "@/lib/mesh/measure";
import { splitPieces } from "@/lib/mesh/pieces";
import { readPieces } from "@/lib/mesh/read";
import { parse3mf } from "@/lib/mesh/threemf";
import { box, join } from "./shapes";

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const file = (name: string) => {
  const data = readFileSync(new URL(`./files/${name}`, import.meta.url));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length) as ArrayBuffer;
};

const BED: Size = [180, 180, 180];
const open = async (name: string, buffer: ArrayBuffer) => layOut(await readPieces(name, buffer), BED);

const VERTICES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 10 : 0, i & 2 ? 20 : 0, i & 4 ? 30 : 0]);
const FACES = [
  [0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4],
  [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5],
];

describe("lectura de archivos", () => {
  it("lee un STL binario", async () => {
    const { info } = await open("cubo20.stl", file("cubo20.stl"));
    expect(info.size).toEqual([20, 20, 20]);
    expect(info.volume).toBeCloseTo(8000, 0);
  });

  it("lee un STL de texto", async () => {
    const facets = FACES.map(
      (face) => `facet normal 0 0 0\nouter loop\n${face.map((i) => `vertex ${VERTICES[i].join(" ")}`).join("\n")}\nendloop\nendfacet`,
    );
    const { info } = await open("CAJA.STL", bytes(`solid caja\n${facets.join("\n")}\nendsolid caja`));
    expect(info.size).toEqual([10, 20, 30]);
    expect(info.volume).toBeCloseTo(6000, 3);
  });

  it("lee un OBJ con cuadriláteros, normales e índices negativos", async () => {
    const vertices = VERTICES.map((vertex) => `v ${vertex.join(" ")}`).join("\r\n");
    const faces = "f 1//1 3//1 4//1 2//1\nf 5 6 8 7\nf 1 2 6 5\nf 3 7 8 4\nf -8 -4 -2 -6\nf 2 4 8 6";
    const { info } = await open("caja.obj", bytes(`# caja\n${vertices}\n${faces}\n`));
    expect(info.size).toEqual([10, 20, 30]);
    expect(info.volume).toBeCloseTo(6000, 3);
  });

  it("lee un STEP", async () => {
    const { info } = await open("cubo.step", file("cubo.step"));
    expect(info.size.every((mm) => mm > 0)).toBe(true);
    expect(info.volume).toBeCloseTo(info.size[0] * info.size[1] * info.size[2], 0);
  });

  const mesh = `<mesh><vertices>${VERTICES.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}" />`).join("")}</vertices><triangles>${FACES.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh>`;
  const threemf = (files: Record<string, string>) =>
    zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))).buffer as ArrayBuffer;

  it("lee un 3MF en centímetros con la pieza girada y desplazada", () => {
    const [triangles, ...rest] = parse3mf(
      threemf({
        "3D/3dmodel.model": `<?xml version="1.0"?><model unit="centimeter"><resources><object id="1" type="model">${mesh}</object></resources><build><item objectid="1" transform="0 1 0 -1 0 0 0 0 1 5 5 0"/></build></model>`,
      }),
    );
    expect(rest).toHaveLength(0);
    expect(boundsOf(triangles).size.map(Math.round)).toEqual([200, 100, 300]);
  });

  it("lee un 3MF de Bambu Studio, con la pieza en otro archivo y objetos que no se imprimen", () => {
    const [triangles, ...rest] = parse3mf(
      threemf({
        "3D/3dmodel.model": `<model unit="millimeter" xmlns:p="x"><resources><object id="2" p:UUID="a" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="2 0 0 0 1 0 0 0 1 0 0 0"/></components></object></resources><build p:UUID="b"><item objectid="2" transform="1 0 0 0 1 0 0 0 1 90 90 0" printable="1"/><item objectid="2" printable="0"/></build></model>`,
        "3D/Objects/object_1.model": `<model unit="millimeter"><resources><object id="1" type="model">${mesh}</object></resources><build/></model>`,
        "Metadata/plate_1.png": "no es un modelo",
      }),
    );
    expect(rest).toHaveLength(0);
    expect(boundsOf(triangles).size).toEqual([20, 20, 30]);
    expect(triangles.length).toBe(12 * 9);
  });

  it("no cuenta los bloques de un 3MF que solo marcan una zona con otros ajustes", () => {
    const modifier = mesh.replace(/x="[^"]*"/g, 'x="500"');
    const [triangles] = parse3mf(
      threemf({
        "3D/3dmodel.model": `<model unit="millimeter"><resources><object id="3" type="model"><components><component objectid="1"/><component objectid="2"/></components></object><object id="1" type="model">${mesh}</object><object id="2" type="other">${modifier}</object></resources><build><item objectid="3"/></build></model>`,
      }),
    );
    expect(triangles.length).toBe(12 * 9);
    expect(boundsOf(triangles).size).toEqual([10, 20, 30]);
  });

  it("rechaza archivos rotos o sin volumen", async () => {
    await expect(readPieces("roto.stl", bytes("esto no es un modelo"))).rejects.toThrow();
    await expect(readPieces("roto.3mf", bytes("esto no es un zip"))).rejects.toThrow();
    await expect(readPieces("plano.obj", bytes("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3"))).rejects.toThrow();
    await expect(readPieces("roto.step", bytes("esto no es un step"))).rejects.toThrow();
  });
});

describe("medidas", () => {
  it("calcula el volumen aunque la pieza esté lejos del origen", () => {
    expect(volumeOf(box(10, 10, 10, [5000, 5000, 5000]))).toBeCloseTo(1000, 0);
  });

  it("sabe si la pieza cabe tumbándola", () => {
    expect(fits([10, 20, 200], [180, 180, 180])).toBe(false);
    expect(fits([10, 20, 200], [250, 100, 100])).toBe(true);
    expect(fits([180, 180, 180], [180, 180, 180])).toBe(true);
  });
});

describe("archivos con varias piezas", () => {
  /** Lo que ocupa cada pieza ya colocada en su tanda. */
  const placed = (...parts: Parameters<typeof join>) => {
    const { beds, info, fits: ok } = layOut(splitPieces(join(...parts)), BED);
    return { info, ok, beds: beds.map((bed) => splitPieces(bed).map(boundsOf)) };
  };

  it("junta en una tanda las piezas que vienen muy separadas", () => {
    const { beds, info, ok } = placed(box(50, 40, 30), box(60, 40, 10, [400, 0, 12]), box(8, 8, 5, [400, 300, 0]));
    expect(ok).toBe(true);
    expect(info).toMatchObject({ size: [50, 40, 30], pieces: 3 });
    expect(info.volume).toBeCloseTo(60_000 + 24_000 + 320, 0);
    expect(beds).toHaveLength(1);
    expect(beds[0]).toHaveLength(3);
    for (const { min } of beds[0]) expect(min[2]).toBeCloseTo(0, 5);
    for (const axis of [0, 1]) {
      const end = Math.max(...beds[0].map(({ min, size }) => min[axis] + size[axis]));
      expect(end - Math.min(...beds[0].map(({ min }) => min[axis]))).toBeLessThanOrEqual(BED[axis]);
    }
  });

  it("usa varias tandas si no caben en una", () => {
    const { beds, ok } = placed(...[0, 1, 2, 3, 4].map((i) => box(100, 100, 20, [i * 200, 0, 0])));
    expect(ok).toBe(true);
    expect(beds.map((bed) => bed.length)).toEqual([1, 1, 1, 1, 1]);
  });

  it("respeta la disposición original cuando cabe", () => {
    const { beds } = placed(box(20, 20, 20), box(20, 20, 20, [70, 90, 0]));
    expect(beds).toHaveLength(1);
    expect(beds[0].map(({ min }) => [min[0], min[1]]).sort((a, b) => a[0] - b[0])).toEqual([[0, 0], [70, 90]]);
  });

  it("no separa las partes que se tocan o van una encima de otra", () => {
    expect(placed(box(20, 20, 20), box(20, 20, 20, [20, 0, 0]), box(5, 5, 5, [5, 5, 30])).info.pieces).toBe(1);
  });

  it("no da por buena una tanda con una pieza que no cabe", () => {
    const { ok, info } = placed(box(100, 100, 100), box(200, 10, 10, [0, 150, 0]));
    expect(ok).toBe(false);
    expect(info.size).toEqual([200, 10, 10]);
  });

  it("apoya por separado los objetos de un 3MF que vienen montados unos sobre otros", () => {
    const { beds, info } = layOut([box(40, 40, 20), box(40, 40, 5, [0, 0, 20])], BED);
    expect(info.pieces).toBe(2);
    expect(beds).toHaveLength(1);
    expect(boundsOf(beds[0]).size[2]).toBe(20);
  });
});
