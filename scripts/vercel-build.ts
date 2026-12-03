/**
 * Vercel build hook (`npm run vercel-build`).
 *
 * Production builds apply pending migrations and the idempotent seed
 * (categories + CMS pages, inserted only if missing) before `next build`, so
 * the database schema always matches the code being deployed. Preview builds
 * skip this: they share the production database through the Neon integration
 * and must never change its schema.
 */
import { execSync } from "node:child_process";

const run = (cmd: string) => execSync(cmd, { stdio: "inherit" });
const isProduction = process.env.VERCEL_ENV === "production";
const hasDatabase = Boolean(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);

if (isProduction && hasDatabase) {
  run("tsx scripts/migrate.ts");
  run("tsx scripts/seed.ts");
} else {
  console.log(`Skipping migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, database ${hasDatabase ? "set" : "not set"}).`);
}
run("next build");
