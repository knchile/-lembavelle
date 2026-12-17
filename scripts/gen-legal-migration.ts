/**
 * Writes drizzle/0006_legal_pages.sql from scripts/legal-pages.ts.
 * Run with: npx tsx scripts/gen-legal-migration.ts
 */
import { readdirSync, writeFileSync } from "node:fs";
import { PRIVACY_POLICY, TERMS } from "./legal-pages";

const DELIM = "$" + "lv" + "$";
const quote = (s: string) => {
  if (s.includes(DELIM)) throw new Error("Text contains the SQL quote delimiter.");
  return DELIM + s + DELIM;
};

const file = readdirSync("drizzle").find((f) => f.startsWith("0006_"));
if (!file) throw new Error("Generate the empty 0006 migration first.");

const sql = `-- Replace the template Privacy Policy and Terms with the final versions.
-- Only pages still holding the original template text are changed, so edits
-- made in the admin panel are never overwritten.
UPDATE "site_pages" SET "body" = ${quote(PRIVACY_POLICY)}, "updated_at" = now()
WHERE "slug" = 'privacy' AND "body" LIKE '%starting template%';
--> statement-breakpoint
UPDATE "site_pages" SET "body" = ${quote(TERMS)}, "updated_at" = now()
WHERE "slug" = 'terms' AND "body" LIKE '%starting template%';
`;
writeFileSync(`drizzle/${file}`, sql);
console.log(`Wrote drizzle/${file}`);
