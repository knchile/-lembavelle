"use client";

import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import type { ActionState } from "@/lib/action";
import { COUNTRIES } from "@/lib/utils";

export function RegisterForm({ action, author, defaultEmail }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; author?: boolean; defaultEmail?: string }) {
  return (
    <ActionForm action={action} className="space-y-5">
      {(s) => (
        <>
          <Field label="Full name" htmlFor="fullName" required error={s.fieldErrors?.fullName}>
            <Input id="fullName" name="fullName" autoComplete="name" required defaultValue={s.values?.fullName} />
          </Field>
          {author && (
            <Field label="Pen name" htmlFor="penName" hint="Optional. Shown on your books and public profile instead of your legal name." error={s.fieldErrors?.penName}>
              <Input id="penName" name="penName" defaultValue={s.values?.penName} />
            </Field>
          )}
          <Field label="Email address" htmlFor="email" required error={s.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={s.values?.email ?? defaultEmail} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone number" htmlFor="phone" required={author} hint="e.g. 0971 234 567" error={s.fieldErrors?.phone}>
              <Input id="phone" name="phone" type="tel" autoComplete="tel" required={author} defaultValue={s.values?.phone} />
            </Field>
            <Field label="Country" htmlFor="country" required error={s.fieldErrors?.country}>
              <Select id="country" name="country" defaultValue={s.values?.country ?? "ZM"}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Password" htmlFor="password" required hint="At least 10 characters, including a letter and a number." error={s.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
          </Field>
          <Checkbox
            name="accept"
            required
            label={
              <>
                I agree to the{" "}
                <Link href="/terms" className="text-forest underline" target="_blank">
                  Terms
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="text-forest underline" target="_blank">
                  Privacy Policy
                </Link>
                .
              </>
            }
          />
          {s.fieldErrors?.accept && <p className="text-xs text-danger">{s.fieldErrors.accept}</p>}
          <SubmitButton className="w-full" size="lg" pendingLabel="Creating your account…">
            {author ? "Create author account" : "Create account"}
          </SubmitButton>
          <p className="text-center text-sm text-ink-soft">
            Already have an account?{" "}
            <Link href="/sign-in" className="text-forest underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </>
      )}
    </ActionForm>
  );
}
