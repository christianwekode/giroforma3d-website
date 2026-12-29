// Saca de Bambu Studio los perfiles de la Bambu Lab P2S y los deja en src/lib/bambu/profiles.json.
//
//   node laminador/perfiles.mjs CARPETA_PROFILES
//
// CARPETA_PROFILES es `resources/profiles` de la misma versión de Bambu Studio que usa el Dockerfile.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const WANTED = {
  machine: "Bambu Lab P2S 0.4 nozzle",
  process: {
    rapido: "0.24mm Standard @BBL P2S",
    estandar: "0.20mm Standard @BBL P2S",
    fino: "0.12mm High Quality @BBL P2S",
  },
  filament: {
    PLA: "Bambu PLA Basic @BBL P2S",
    PETG: "Bambu PETG Basic @BBL P2S 0.4 nozzle",
  },
};

const folder = process.argv[2];
if (!folder) throw new Error("Falta la carpeta de perfiles de Bambu Studio.");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));

/** Cada perfil solo guarda lo que cambia respecto a otro. Aquí se juntan todos en uno completo. */
function complete(kind, name) {
  const files = readdirSync(join(folder, "BBL", kind), { recursive: true }).filter((file) => file.endsWith(".json"));
  const byName = new Map(files.map((file) => read(join(folder, "BBL", kind, file))).map((profile) => [profile.name, profile]));
  const merge = (current) => {
    const profile = byName.get(current);
    if (!profile) throw new Error(`No existe el perfil "${current}" en ${kind}.`);
    const includes = [profile.include ?? []].flat().map(merge);
    return Object.assign(profile.inherits ? merge(profile.inherits) : {}, ...includes, profile);
  };
  const profile = { ...merge(name), inherits: "", from: "system" };
  delete profile.include;
  return profile;
}

const each = (kind, names) =>
  Object.fromEntries(Object.entries(names).map(([id, name]) => [id, complete(kind, name)]));

const profiles = {
  version: read(join(folder, "BBL.json")).version,
  machine: complete("machine", WANTED.machine),
  process: each("process", WANTED.process),
  filament: each("filament", WANTED.filament),
};
writeFileSync(new URL("../src/lib/bambu/profiles.json", import.meta.url), `${JSON.stringify(profiles, null, 2)}\n`);
console.log(`Perfiles ${profiles.version} guardados.`);
