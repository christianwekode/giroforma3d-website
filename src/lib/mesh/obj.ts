import type { Triangles } from "../slicer/types";

/** Lee un OBJ. Solo importa la geometría: vértices y caras. */
export function parseObj(buffer: ArrayBuffer): Triangles {
  const text = new TextDecoder().decode(buffer);
  const vertices: number[] = [];
  const out: number[] = [];
  const line = /^[ \t]*([vf])[ \t]+(.*)$/gm;
  for (let match = line.exec(text); match; match = line.exec(text)) {
    const parts = match[2].trim().split(/\s+/);
    if (match[1] === "v") {
      vertices.push(Number(parts[0]), Number(parts[1]), Number(parts[2]));
      continue;
    }
    const count = vertices.length / 3;
    const corners = parts.map((part) => {
      const index = parseInt(part, 10);
      return index < 0 ? count + index : index - 1;
    });
    for (let i = 1; i + 1 < corners.length; i++) {
      for (const corner of [corners[0], corners[i], corners[i + 1]]) {
        out.push(vertices[corner * 3], vertices[corner * 3 + 1], vertices[corner * 3 + 2]);
      }
    }
  }
  return new Float32Array(out);
}
