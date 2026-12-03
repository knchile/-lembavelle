import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { registerReaderAction } from "@/actions/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  if (await getCurrentUser()) redirect("/library");
  return (
    <AuthShell
      eyebrow="Join lembavelle."
      title="Your library, everywhere you read."
      intro={
        <>
          <p>Create a free reader account to keep your purchases in one place, read online on any device and pick up exactly where you left off.</p>
          <p className="mt-4">
            Are you a writer?{" "}
            <Link href="/register/author" className="text-forest underline underline-offset-4">
              Register as an author
            </Link>
            .
          </p>
        </>
      }
    >
      <RegisterForm action={registerReaderAction} defaultEmail={email} />
    </AuthShell>
  );
}
