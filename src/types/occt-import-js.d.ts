declare module "occt-import-js" {
  interface Mesh {
    name: string;
    attributes: { position: { array: number[] }; normal?: { array: number[] } };
    index: { array: number[] };
  }
  interface Params {
    linearUnit?: "millimeter" | "centimeter" | "meter" | "inch" | "foot";
    linearDeflectionType?: "bounding_box_ratio" | "absolute_value";
    linearDeflection?: number;
    angularDeflection?: number;
  }
  interface Occt {
    ReadStepFile(content: Uint8Array, params: Params | null): { success: boolean; meshes: Mesh[] };
  }
  export default function createOcct(options?: { locateFile?: (path: string) => string }): Promise<Occt>;
}
