import { PGlite, type Transaction } from "@electric-sql/pglite";
import { camelRows, type Db, type Queries } from "./connect";
import { SCHEMA } from "./schema";

const FOLDER = ".datos";

/**
 * Postgres dentro del propio proceso, para desarrollar y hacer pruebas sin instalar nada.
 * Guarda los datos en `.datos/`; bórrala para empezar de cero.
 */
export async function openLocal(folder = FOLDER): Promise<Db> {
  const local = await PGlite.create(folder);
  await local.query(SCHEMA);
  return {
    ...queries(local),
    transaction: <T>(work: (tx: Queries) => Promise<T>) => local.transaction((tx) => work(queries(tx))) as Promise<T>,
  };
}

function queries(source: PGlite | Transaction): Queries {
  return {
    query: async <Row>(sql: string, params?: unknown[]) => {
      const result = await source.query<Record<string, unknown>>(sql, params);
      return camelRows<Row>(result.rows);
    },
  };
}
