import { strFromU8, unzipSync } from "fflate";
import type { Triangles } from "../slicer/types";

const MAX_UNZIPPED = 300 * 1024 * 1024;
/** Un archivo pequeño puede repetir la misma pieza muchas veces hasta llenar la memoria. */
const MAX_TRIANGLES = 4_000_000;

const UNITS: Record<string, number> = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  inch: 25.4,
  foot: 304.8,
  meter: 1000,
};

/** 12 números por filas, como en el archivo: los tres últimos son el desplazamiento. */
type Transform = number[];

interface Reference {
  path: string;
  id: string;
  transform?: Transform;
}

interface ModelObject {
  /** `false` en soportes y en los bloques que solo marcan una zona con otros ajustes o un hueco. */
  printed: boolean;
  vertices: number[];
  triangles: number[];
  parts: Reference[];
}

interface Model {
  unit: number;
  objects: Map<string, ModelObject>;
  items: Reference[];
}

/** Lee los objetos de un 3MF, también los de Bambu Studio y PrusaSlicer, que los reparten en varios archivos. */
export function parse3mf(buffer: ArrayBuffer): Triangles[] {
  let unzipped = 0;
  const files = unzipSync(new Uint8Array(buffer), {
    filter: (file) => {
      if (!file.name.toLowerCase().endsWith(".model")) return false;
      unzipped += file.originalSize;
      if (unzipped > MAX_UNZIPPED) throw new Error("3MF demasiado grande");
      return true;
    },
  });
  const models = new Map<string, Model>();
  const load = (path: string) => {
    let model = models.get(path);
    if (!model) {
      const data = files[path.replace(/^\//, "")];
      if (!data) throw new Error(`Falta ${path} en el 3MF`);
      model = readModel(strFromU8(data), path);
      models.set(path, model);
    }
    return model;
  };

  const main = Object.keys(files).find((name) => /^3d\/[^/]+\.model$/i.test(name)) ?? Object.keys(files)[0];
  if (!main) throw new Error("3MF sin modelo");

  const root = load(`/${main}`);
  let count = 0;
  const place = (out: number[], reference: Reference, transforms: Transform[], depth: number) => {
    const object = load(reference.path).objects.get(reference.id);
    if (!object?.printed || depth > 16) return;
    count += object.triangles.length / 3;
    if (count > MAX_TRIANGLES) throw new Error("3MF demasiado grande");
    const chain = reference.transform ? [reference.transform, ...transforms] : transforms;
    for (const index of object.triangles) {
      let x = object.vertices[index * 3];
      let y = object.vertices[index * 3 + 1];
      let z = object.vertices[index * 3 + 2];
      for (const t of chain) {
        [x, y, z] = [
          x * t[0] + y * t[3] + z * t[6] + t[9],
          x * t[1] + y * t[4] + z * t[7] + t[10],
          x * t[2] + y * t[5] + z * t[8] + t[11],
        ];
      }
      out.push(x * root.unit, y * root.unit, z * root.unit);
    }
    for (const part of object.parts) place(out, part, chain, depth + 1);
  };
  return root.items.map((item) => {
    const out: number[] = [];
    place(out, item, [], 0);
    return new Float32Array(out);
  });
}

function readModel(xml: string, path: string): Model {
  const model: Model = { unit: 1, objects: new Map(), items: [] };
  let current: ModelObject | undefined;
  const tag = /<(?:\w+:)?(model|object|vertex|triangle|component|item)\s([^>]*)>/g;
  for (let match = tag.exec(xml); match; match = tag.exec(xml)) {
    const attributes = match[2];
    switch (match[1]) {
      case "vertex":
        current?.vertices.push(
          Number(attribute(attributes, "x")),
          Number(attribute(attributes, "y")),
          Number(attribute(attributes, "z")),
        );
        break;
      case "triangle":
        current?.triangles.push(
          Number(attribute(attributes, "v1")),
          Number(attribute(attributes, "v2")),
          Number(attribute(attributes, "v3")),
        );
        break;
      case "object":
        current = {
          printed: !/support|other/i.test(attribute(attributes, "type") ?? ""),
          vertices: [],
          triangles: [],
          parts: [],
        };
        model.objects.set(attribute(attributes, "id") ?? "", current);
        break;
      case "component":
        current?.parts.push(reference(attributes, path));
        break;
      case "item":
        if (attribute(attributes, "printable") !== "0") model.items.push(reference(attributes, path));
        break;
      case "model":
        model.unit = UNITS[attribute(attributes, "unit") ?? "millimeter"] ?? 1;
        break;
    }
  }
  return model;
}

function reference(attributes: string, path: string): Reference {
  const transform = attribute(attributes, "transform")?.trim().split(/\s+/).map(Number);
  return {
    path: attribute(attributes, "path") ?? path,
    id: attribute(attributes, "objectid") ?? "",
    transform: transform?.length === 12 ? transform : undefined,
  };
}

const patterns = new Map<string, RegExp>();

function attribute(attributes: string, name: string): string | undefined {
  let pattern = patterns.get(name);
  if (!pattern) {
    pattern = new RegExp(`(?:^|[\\s:])${name}\\s*=\\s*["']([^"']*)["']`);
    patterns.set(name, pattern);
  }
  return pattern.exec(attributes)?.[1];
}
