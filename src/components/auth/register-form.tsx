"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import type { ActionState } from "@/lib/action";
import { SIGNUP_SOURCES } from "@/lib/signup-sources";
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
          {author && (
            <SignupSourceField
              defaultValue={s.values?.signupSource}
              defaultDetail={s.values?.signupSourceDetail}
              error={s.fieldErrors?.signupSource}
            />
          )}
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

const DETAIL_PROMPT: Record<string, { label: string; placeholder: string }> = {
  other: { label: "Where was that?", placeholder: "e.g. a poster, a podcast, a WhatsApp group" },
  church_school_event: { label: "Which one?", placeholder: "e.g. the name of the church, school or event" },
};

function SignupSourceField({ defaultValue, defaultDetail, error }: { defaultValue?: string; defaultDetail?: string; error?: string }) {
  const [source, setSource] = useState(defaultValue ?? "");
  const detail = DETAIL_PROMPT[source];
  return (
    <div className="space-y-3">
      <Field label="How did you hear about lembavelle.?" htmlFor="signupSource" required error={error}>
        <Select id="signupSource" name="signupSource" required value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="" disabled>
            Choose one…
          </option>
          {SIGNUP_SOURCES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      {detail && (
        <Field label={detail.label} htmlFor="signupSourceDetail" hint="Optional">
          <Input id="signupSourceDetail" name="signupSourceDetail" maxLength={120} placeholder={detail.placeholder} defaultValue={defaultDetail} />
        </Field>
      )}
    </div>
  );
}
