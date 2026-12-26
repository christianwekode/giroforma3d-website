import type { Triangles } from "../slicer/types";

const HEADER = 84;
const RECORD = 50;

/** Lee un STL binario o de texto. */
export function parseStl(buffer: ArrayBuffer): Triangles {
  const view = new DataView(buffer);
  if (buffer.byteLength >= HEADER) {
    const count = view.getUint32(80, true);
    if (count > 0 && HEADER + count * RECORD <= buffer.byteLength && !looksLikeText(buffer, count)) {
      const out = new Float32Array(count * 9);
      for (let t = 0; t < count; t++) {
        const base = HEADER + t * RECORD + 12;
        for (let i = 0; i < 9; i++) out[t * 9 + i] = view.getFloat32(base + i * 4, true);
      }
      return out;
    }
  }
  const text = new TextDecoder().decode(buffer);
  const values: number[] = [];
  const vertex = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  for (let match = vertex.exec(text); match; match = vertex.exec(text)) {
    values.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  return new Float32Array(values.slice(0, values.length - (values.length % 9)));
}

/** Algunos STL de texto tienen justo en el byte 80 algo que parece un número de triángulos. */
function looksLikeText(buffer: ArrayBuffer, count: number): boolean {
  if (HEADER + count * RECORD === buffer.byteLength) return false;
  const start = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength)));
  return start.trimStart().startsWith("solid") && start.includes("facet");
}
