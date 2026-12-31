import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { TwoFactorForm } from "@/components/auth/two-factor-form";
import { getCurrentUser } from "@/server/auth";
import { pendingTwoFactor } from "@/server/two-factor";

export const metadata: Metadata = { title: "Enter your sign-in code", robots: { index: false } };

export default async function VerifySignInPage() {
  if (await getCurrentUser()) redirect("/library");
  const pending = await pendingTwoFactor();
  return (
    <AuthShell
      eyebrow="Two-step sign-in"
      title="Check your email."
      intro={
        pending ? (
          <p>
            We sent a 6-digit code to <strong>{pending.e}</strong>. It expires in 10 minutes. Lembavelle will never ask you for
            this code by phone or WhatsApp.
          </p>
        ) : (
          <p>
            Your sign-in has expired. <Link href="/sign-in" className="underline">Sign in again</Link>.
          </p>
        )
      }
    >
      {pending && <TwoFactorForm />}
    </AuthShell>
  );
}
