/**
 * Vercel build hook (`npm run vercel-build`).
 *
 * Production builds apply pending migrations and the idempotent seed
 * (categories + CMS pages, inserted only if missing) before `next build`, so
 * the database schema always matches the code being deployed. Preview builds
 * skip this: they share the production database through the Neon integration
 * and must never change its schema.
 *
 * If BOOTSTRAP_ADMIN_EMAIL is set, that existing account is promoted to
 * super_admin (no account is created and no password is involved).
 */
import { execFileSync, execSync } from "node:child_process";

const run = (cmd: string) => execSync(cmd, { stdio: "inherit" });
const isProduction = process.env.VERCEL_ENV === "production";
const hasDatabase = Boolean(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);

if (isProduction && hasDatabase) {
  run("tsx scripts/migrate.ts");
  run("tsx scripts/seed.ts");
  // Optional one-off: promote the owner's self-registered account to super_admin.
  const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  if (bootstrapEmail) {
    // Arguments are passed without a shell, so the value is never interpreted.
    execFileSync("npx", ["tsx", "scripts/create-admin.ts", "--promote-only", "--role", "super_admin", "--email", bootstrapEmail], {
      stdio: "inherit",
    });
  }
} else {
  console.log(`Skipping migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, database ${hasDatabase ? "set" : "not set"}).`);
}
run("next build");
