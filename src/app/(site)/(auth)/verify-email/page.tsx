import type { Metadata } from "next";
import { verifyEmailToken } from "@/actions/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResendVerificationForm } from "@/components/auth/simple-forms";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { getCurrentUser } from "@/server/auth";
import { PixelEventTracker } from "@/components/analytics/pixel-event";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string; pending?: string }> }) {
  const { token, pending } = await searchParams;
  if (token) {
    const result = await verifyEmailToken(token);
    const user = await getCurrentUser();
    return (
      <AuthShell eyebrow="Email verification" title={result === "ok" ? "Your email is verified." : "This link has expired."}>
        {result === "ok" ? (
          <div className="space-y-5">
            <Alert tone="success">Thank you — your account is fully active. Any books purchased with this email address are now in your library.</Alert>
            <ButtonLink href={user?.role === "author" ? "/dashboard" : user ? "/library" : "/sign-in"}>Continue</ButtonLink>
          </div>
        ) : (
          <div className="space-y-5">
            <Alert tone="error">The verification link is invalid, already used or expired.</Alert>
            {user && !user.emailVerifiedAt && <ResendVerificationForm />}
          </div>
        )}
      </AuthShell>
    );
  }
  const user = await getCurrentUser();
  return (
    <AuthShell
      eyebrow="One last step"
      title="Check your inbox."
      intro={<p>We sent a verification link to {user ? <strong>{user.email}</strong> : "your email address"}. Click it to activate your account.</p>}
    >
      {/* Registration redirects here with ?pending=1; count each new account once. */}
      {pending === "1" && user && (user.role === "author" || user.role === "reader") && (
        <PixelEventTracker event="CompleteRegistration" onceKey={`reg_${user.id}`} params={{ content_name: user.role === "author" ? "Author sign-up" : "Reader sign-up", status: true }} />
      )}
      {user?.emailVerifiedAt ? (
        <div className="space-y-5">
          <Alert tone="success">Your email address is already verified.</Alert>
          <ButtonLink href={user.role === "author" ? "/dashboard" : "/library"}>Continue</ButtonLink>
        </div>
      ) : user ? (
        <div className="space-y-4 text-sm text-ink-soft">
          <p>Didn&apos;t receive it? Check your spam folder, or request a new link.</p>
          <ResendVerificationForm />
        </div>
      ) : (
        <ButtonLink href="/sign-in">Sign in</ButtonLink>
      )}
    </AuthShell>
  );
}
