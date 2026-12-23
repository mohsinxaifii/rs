import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export const DEFAULT_DEV_DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:54320/postgres";

function create() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? DEFAULT_DEV_DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  });
  return { pool, db: drizzle(pool, { schema }) };
}

// One pool per process; reuse it across hot reloads in development.
const g = globalThis as unknown as { __sellmerge?: ReturnType<typeof create> };
const created = g.__sellmerge ?? create();
if (process.env.NODE_ENV !== "production") g.__sellmerge = created;

export const db: NodePgDatabase<typeof schema> = created.db;
export const pool: Pool = created.pool;
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export { schema };
