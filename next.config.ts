import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Base de datos de desarrollo: carga archivos propios que no se pueden empaquetar.
  serverExternalPackages: ["@electric-sql/pglite"],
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
