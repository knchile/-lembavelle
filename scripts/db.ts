import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";

export function connect() {
  // Schema changes go through a direct connection when one is available
  // (Neon/Vercel set DATABASE_URL_UNPOOLED); the app itself uses the pooled URL.
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 1, prepare: false });
  return { client, db: drizzle(client, { schema }), schema };
}
