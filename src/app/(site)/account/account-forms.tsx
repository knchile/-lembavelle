"use client";

import { changePasswordAction, setTwoFactorAction } from "@/actions/auth";
import { updateAccountAction } from "@/actions/reader";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { COUNTRIES } from "@/lib/utils";

export function AccountForm({ user }: { user: { fullName: string; phone: string | null; country: string; emailNotifications: boolean } }) {
  return (
    <ActionForm action={updateAccountAction} className="space-y-5">
      {(s) => (
        <>
          <Field label="Full name" htmlFor="fullName" error={s.fieldErrors?.fullName}>
            <Input id="fullName" name="fullName" defaultValue={s.values?.fullName ?? user.fullName} required />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone" htmlFor="phone" error={s.fieldErrors?.phone}>
              <Input id="phone" name="phone" defaultValue={s.values?.phone ?? user.phone ?? ""} />
            </Field>
            <Field label="Country" htmlFor="country">
              <Select id="country" name="country" defaultValue={s.values?.country ?? user.country}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Checkbox name="emailNotifications" defaultChecked={user.emailNotifications} label="Email me copies of important notifications (purchases, sales, approvals)." />
          <SubmitButton>Save details</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePasswordAction} resetOnSuccess className="space-y-5">
      {(s) => (
        <>
          <Field label="Current password" htmlFor="current" error={s.fieldErrors?.current}>
            <Input id="current" name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="New password" htmlFor="password" error={s.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton variant="secondary">Change password</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function TwoFactorToggle({ enabled, locked }: { enabled: boolean; locked: boolean }) {
  if (locked) {
    return <p className="text-sm text-ink-soft">Two-step sign-in is always on for staff accounts.</p>;
  }
  return (
    <ActionForm action={setTwoFactorAction} resetOnSuccess className="space-y-5">
      {(s) => (
        <>
          <p className="text-sm text-ink-soft">
            {enabled
              ? "On. After your password, we email you a 6-digit code to finish signing in."
              : "Off. Turn it on and we'll email you a 6-digit code each time you sign in, so your password alone isn't enough to get into your account."}
          </p>
          <input type="hidden" name="enable" value={enabled ? "0" : "1"} />
          <Field label="Confirm with your password" htmlFor="tf-password" error={s.fieldErrors?.password}>
            <Input id="tf-password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <SubmitButton variant={enabled ? "secondary" : "primary"}>
            {enabled ? "Turn off two-step sign-in" : "Turn on two-step sign-in"}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
