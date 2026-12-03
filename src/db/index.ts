import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const client = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    // Neon's pooled (PgBouncer) endpoint does not support prepared statements.
    prepare: process.env.DATABASE_PREPARE === "true",
  });
  return drizzle(client, { schema });
}

type Database = ReturnType<typeof createDb>;
const globalForDb = globalThis as unknown as { lembavelleDb?: Database };

// Connect on first use, not at import time, so `next build` can analyse
// routes without a database and a missing DATABASE_URL fails loudly at runtime.
function getDb(): Database {
  return (globalForDb.lembavelleDb ??= createDb());
}

export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
export type DB = Database;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export { schema };
