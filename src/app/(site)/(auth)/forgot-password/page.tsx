import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/simple-forms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell eyebrow="Account recovery" title="Forgot your password?" intro={<p>Enter the email address you registered with and we will send you a secure link to choose a new password.</p>}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
