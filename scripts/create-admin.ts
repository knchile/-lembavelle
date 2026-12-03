/**
 * Create or promote an administrator. No credentials are hardcoded.
 *
 *   npm run admin:create -- --email you@example.com --name "Your Name" [--role super_admin]
 *
 * The password is read from the ADMIN_PASSWORD environment variable or
 * prompted interactively (input hidden). If the user already exists, only the
 * role is changed and the password is left untouched.
 *
 * With --promote-only the script never creates an account: it promotes an
 * existing user (who chose their own password at sign-up) or does nothing.
 * The Vercel build uses this with BOOTSTRAP_ADMIN_EMAIL.
 */
import { createInterface } from "node:readline";
import { sql } from "drizzle-orm";
import { hashPassword } from "../src/lib/password";
import { connect } from "./db";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function promptHidden(q: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => {
      if (s.includes(q)) out.output.write(s);
    };
    rl.question(q, (a) => {
      rl.close();
      process.stdout.write("\n");
      resolve(a);
    });
  });
}

async function main() {
  const email = arg("email")?.toLowerCase();
  const name = arg("name") ?? "Administrator";
  const role = (arg("role") ?? "super_admin") as "super_admin" | "admin" | "editor";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Provide --email");
  if (!["super_admin", "admin", "editor"].includes(role)) throw new Error("--role must be super_admin, admin or editor");

  const { client, db, schema } = connect();
  const [existing] = await db
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${email}`);
  if (!existing && process.argv.includes("--promote-only")) {
    console.log(`No account for ${email} yet: sign up on the site first, then redeploy.`);
    await client.end();
    return;
  }
  if (existing) {
    await db
      .update(schema.users)
      .set({ role, status: "active", emailVerifiedAt: existing.emailVerifiedAt ?? new Date() })
      .where(sql`${schema.users.id} = ${existing.id}`);
    console.log(`Promoted ${email} to ${role}.`);
  } else {
    const password = process.env.ADMIN_PASSWORD ?? (await promptHidden("Password (min 12 chars): "));
    if (password.length < 12) throw new Error("Password must be at least 12 characters.");
    await db.insert(schema.users).values({
      email,
      fullName: name,
      passwordHash: await hashPassword(password),
      role,
      emailVerifiedAt: new Date(),
    });
    console.log(`Created ${role} ${email}.`);
  }
  await db.insert(schema.auditLogs).values({ action: "admin.created_via_cli", entityType: "user", details: { email, role } });
  await client.end();
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
