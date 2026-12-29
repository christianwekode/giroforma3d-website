import type { NextConfig } from "next";

/** El lector de STEP lo carga al usarlo, así que Next no lo ve al compilar. */
const STEP_READER = "./node_modules/occt-import-js/dist/occt-import-js.wasm";

const nextConfig: NextConfig = {
  // Cargan archivos propios que no se pueden empaquetar: la base de datos de desarrollo y el lector de STEP.
  // La de Sandbox solo hace falta si se lamina en el servidor.
  serverExternalPackages: ["@electric-sql/pglite", "occt-import-js", "@vercel/sandbox"],
  outputFileTracingIncludes: {
    "/presupuesto": [STEP_READER],
    "/api/presupuesto": [STEP_READER],
  },
  experimental: {
    // El archivo 3D viaja en una server action. Vercel no admite más de 4,5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  turbopack: {
    resolveAlias: {
      // occt-import-js solo usa estos módulos cuando se ejecuta en Node.
      fs: { browser: "./src/lib/empty.ts" },
      path: { browser: "./src/lib/empty.ts" },
      crypto: { browser: "./src/lib/empty.ts" },
    },
  },
};

export default nextConfig;
