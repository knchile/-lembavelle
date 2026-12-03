"use client";

import { forgotPasswordAction, resendVerificationAction, resetPasswordAction } from "@/actions/auth";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  return (
    <ActionForm action={forgotPasswordAction} className="space-y-5">
      {(s) => (
        <>
          <Field label="Email address" htmlFor="email" required>
            <Input id="email" name="email" type="email" required defaultValue={s.values?.email} />
          </Field>
          <SubmitButton className="w-full" size="lg">
            Send reset link
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetPasswordAction} className="space-y-5">
      {(s) => (
        <>
          <input type="hidden" name="token" value={token} />
          <Field label="New password" htmlFor="password" required error={s.fieldErrors?.password} hint="At least 10 characters, including a letter and a number.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" required error={s.fieldErrors?.confirm}>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full" size="lg">
            Update password
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function ResendVerificationForm() {
  return (
    <ActionForm action={resendVerificationAction}>
      <SubmitButton variant="secondary">Resend verification email</SubmitButton>
    </ActionForm>
  );
}
