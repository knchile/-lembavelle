import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/misc";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const sp = await searchParams;
  if (await getCurrentUser()) redirect(sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/library");
  return (
    <AuthShell eyebrow="Welcome back" title="Sign in to lembavelle." intro={<p>Readers, authors and editors all sign in here.</p>}>
      {sp.reset && <Alert tone="success" className="mb-5">Your password was changed. Please sign in.</Alert>}
      <SignInForm next={sp.next} />
    </AuthShell>
  );
}
