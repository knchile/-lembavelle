"use client";

import Link from "next/link";
import { resendTwoFactorAction, verifyTwoFactorAction } from "@/actions/auth";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input } from "@/components/ui/input";

export function TwoFactorForm() {
  return (
    <div className="space-y-6">
      <ActionForm action={verifyTwoFactorAction} className="space-y-5">
        {(s) => (
          <>
            <Field label="6-digit code" htmlFor="code" required error={s.fieldErrors?.code}>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]{6,7}"
                maxLength={7}
                required
                autoFocus
                className="text-center font-mono text-2xl tracking-[0.4em]"
              />
            </Field>
            <SubmitButton className="w-full" size="lg" pendingLabel="Checking…">
              Verify and sign in
            </SubmitButton>
          </>
        )}
      </ActionForm>
      <ActionForm action={resendTwoFactorAction} className="text-center text-sm">
        <SubmitButton variant="ghost" size="sm" pendingLabel="Sending…">
          Didn&apos;t get it? Send a new code
        </SubmitButton>
      </ActionForm>
      <p className="text-center text-sm text-ink-soft">
        Wrong account?{" "}
        <Link href="/sign-in" className="text-forest underline underline-offset-4">
          Start again
        </Link>
      </p>
    </div>
  );
}
