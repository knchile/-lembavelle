/**
 * Vercel build hook (`npm run vercel-build`).
 *
 * Production builds apply pending migrations and the idempotent seed
 * (categories + CMS pages, inserted only if missing) before `next build`, so
 * the database schema always matches the code being deployed. Preview builds
 * skip this: they share the production database through the Neon integration
 * and must never change its schema.
 *
 * If BOOTSTRAP_ADMIN_EMAIL is set, that account is promoted to super_admin.
 * If it does not exist yet and BOOTSTRAP_ADMIN_PASSWORD is also set (as a
 * Sensitive variable), it is created with that one-time password; only its
 * hash is stored, and an existing account's password is never changed. Clear
 * BOOTSTRAP_ADMIN_PASSWORD after the deploy and change the password on /account.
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
    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim();
    const args = ["tsx", "scripts/create-admin.ts", "--role", "super_admin", "--email", bootstrapEmail];
    if (!bootstrapPassword) args.push("--promote-only");
    // Arguments are passed without a shell, so the value is never interpreted.
    // The password travels only through the child's environment, never argv or logs.
    execFileSync("npx", args, {
      stdio: "inherit",
      env: { ...process.env, ADMIN_PASSWORD: bootstrapPassword ?? "" },
    });
  }
} else {
  console.log(`Skipping migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, database ${hasDatabase ? "set" : "not set"}).`);
}
// Report which storage the deployment will use (names only, never values).
const storage = process.env.S3_BUCKET
  ? "S3 bucket"
  : process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN
    ? `Vercel Blob (${process.env.BLOB_STORE_ID ? "BLOB_STORE_ID" : "BLOB_READ_WRITE_TOKEN"})`
    : "none configured";
console.log(`File storage: ${storage}. Images: ${process.env.CLOUDINARY_CLOUD_NAME ? "Cloudinary" : storage}.`);
run("next build");
