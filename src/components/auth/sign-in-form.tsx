"use client";

import Link from "next/link";
import { signInAction } from "@/actions/auth";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input } from "@/components/ui/input";

export function SignInForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signInAction} className="space-y-5">
      {(s) => (
        <>
          <input type="hidden" name="next" value={next ?? ""} />
          <Field label="Email address" htmlFor="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={s.values?.email} />
          </Field>
          <Field label="Password" htmlFor="password" required>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <div className="text-right text-sm">
            <Link href="/forgot-password" className="text-forest underline-offset-4 hover:underline">
              Forgot your password?
            </Link>
          </div>
          <SubmitButton className="w-full" size="lg" pendingLabel="Signing in…">
            Sign in
          </SubmitButton>
          <p className="text-center text-sm text-ink-soft">
            New to lembavelle.?{" "}
            <Link href="/register" className="text-forest underline underline-offset-4">
              Create a reader account
            </Link>{" "}
            or{" "}
            <Link href="/register/author" className="text-forest underline underline-offset-4">
              join as an author
            </Link>
            .
          </p>
        </>
      )}
    </ActionForm>
  );
}
