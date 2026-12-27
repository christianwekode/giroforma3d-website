import { attachDatabasePool } from "@vercel/functions";
import { Pool, type ClientBase } from "pg";
import { SCHEMA } from "./schema";

export interface Queries {
  /** Los nombres de las columnas llegan en camelCase. */
  query<Row>(sql: string, params?: unknown[]): Promise<Row[]>;
}

export interface Db extends Queries {
  transaction<T>(work: (tx: Queries) => Promise<T>): Promise<T>;
}

// Se guarda aquí para que los cambios de código en desarrollo no abran más conexiones.
const holder = globalThis as { giroformaDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  holder.giroformaDb ??= open().catch((error) => {
    holder.giroformaDb = undefined;
    throw error;
  });
  return holder.giroformaDb;
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) return openPostgres(url);
  if (process.env.NODE_ENV === "development") {
    const { openLocal } = await import("./local");
    return openLocal();
  }
  throw new Error("Falta la base de datos: define DATABASE_URL.");
}

export async function openPostgres(url: string): Promise<Db> {
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 });
  pool.on("error", (error) => console.error("Se ha perdido una conexión con la base de datos:", error));
  attachDatabasePool(pool);

  const transaction = async <T>(work: (tx: Queries) => Promise<T>): Promise<T> => {
    const client = await pool.connect();
    let broken = false;
    try {
      await client.query("begin");
      const result = await work(queries(client));
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => (broken = true));
      throw error;
    } finally {
      client.release(broken);
    }
  };
  await pool.query(SCHEMA);
  return { ...queries(pool), transaction };
}

function queries(source: Pool | ClientBase): Queries {
  return {
    query: async <Row>(sql: string, params?: unknown[]) => {
      const result = await source.query(sql, params);
      return camelRows<Row>(result.rows);
    },
  };
}

const camel = (name: string) => name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function camelRows<Row>(rows: Record<string, unknown>[]): Row[] {
  return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])) as Row);
}
