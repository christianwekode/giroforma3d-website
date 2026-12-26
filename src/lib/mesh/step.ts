import type { Triangles } from "../slicer/types";

/** Lee un STEP con OpenCascade. Es pesado (7 MB), así que solo se descarga si hace falta. */
export async function parseStep(buffer: ArrayBuffer, wasmUrl?: string): Promise<Triangles> {
  const { default: createOcct } = await import("occt-import-js");
  const occt = await createOcct(wasmUrl ? { locateFile: () => wasmUrl } : {});
  const result = occt.ReadStepFile(new Uint8Array(buffer), {
    linearUnit: "millimeter",
    linearDeflectionType: "absolute_value",
    linearDeflection: 0.05,
    angularDeflection: 0.3,
  });
  if (!result.success) throw new Error("STEP ilegible");
  const total = result.meshes.reduce((sum, mesh) => sum + mesh.index.array.length, 0);
  const out = new Float32Array(total * 3);
  let at = 0;
  for (const mesh of result.meshes) {
    const position = mesh.attributes.position.array;
    for (const corner of mesh.index.array) {
      out[at++] = position[corner * 3];
      out[at++] = position[corner * 3 + 1];
      out[at++] = position[corner * 3 + 2];
    }
  }
  return out;
}
