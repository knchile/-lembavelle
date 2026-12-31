import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isStaffRole, requireUser } from "@/server/auth";
import { AccountForm, PasswordForm, TwoFactorToggle } from "./account-forms";

export const metadata: Metadata = { title: "Account settings", robots: { index: false } };

export default async function AccountPage() {
  const session = await requireUser({ next: "/account" });
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.id));
  return (
    <div className="container-page max-w-3xl py-12 md:py-16">
      <h1 className="mb-2 text-5xl text-forest">Account settings</h1>
      <p className="mb-10 text-sm text-ink-soft">
        Signed in as {user.email}
        {user.emailVerifiedAt ? " · verified" : " · not verified"}
      </p>
      <section className="border hairline bg-white p-6 sm:p-8">
        <h2 className="mb-5 text-2xl text-forest">Your details</h2>
        <AccountForm user={user} />
      </section>
      <section className="mt-8 border hairline bg-white p-6 sm:p-8">
        <h2 className="mb-5 text-2xl text-forest">Password</h2>
        <PasswordForm />
      </section>
      <section className="mt-8 border hairline bg-white p-6 sm:p-8">
        <h2 className="mb-5 text-2xl text-forest">Two-step sign-in</h2>
        <TwoFactorToggle enabled={user.twoFactorEnabled || isStaffRole(user.role)} locked={isStaffRole(user.role)} />
      </section>
    </div>
  );
}
