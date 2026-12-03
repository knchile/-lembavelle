import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/simple-forms";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthShell eyebrow="Account recovery" title="Choose a new password">
      {token ? <ResetPasswordForm token={token} /> : <Alert tone="error">This reset link is incomplete. Please request a new one.</Alert>}
    </AuthShell>
  );
}
