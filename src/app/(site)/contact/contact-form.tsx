"use client";

import { contactAction } from "@/actions/public";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

export function ContactForm({ topic }: { topic?: string }) {
  return (
    <ActionForm action={contactAction} resetOnSuccess className="space-y-5">
      {(s) => (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" htmlFor="c-name" required error={s.fieldErrors?.name}>
              <Input id="c-name" name="name" required defaultValue={s.values?.name} />
            </Field>
            <Field label="Email" htmlFor="c-email" required error={s.fieldErrors?.email}>
              <Input id="c-email" name="email" type="email" required defaultValue={s.values?.email} />
            </Field>
          </div>
          <Field label="Phone or WhatsApp number (optional)" htmlFor="c-phone" hint="So we can call you if that's quicker. Outside Zambia, include your country code." error={s.fieldErrors?.phone}>
            <Input id="c-phone" name="phone" type="tel" autoComplete="tel" maxLength={20} defaultValue={s.values?.phone} />
          </Field>
          <Field label="Topic" htmlFor="c-topic">
            <Select id="c-topic" name="topic" defaultValue={s.values?.topic ?? topic ?? "general"}>
              <option value="general">General enquiry</option>
              <option value="reader_support">Reader support (orders, library)</option>
              <option value="author_support">Author support</option>
              <option value="publisher">Publisher partnership</option>
              <option value="press">Press & media</option>
              <option value="privacy">Privacy or data request</option>
            </Select>
          </Field>
          <Field label="Message" htmlFor="c-message" required error={s.fieldErrors?.message}>
            <Textarea id="c-message" name="message" rows={6} required defaultValue={s.values?.message} />
          </Field>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <SubmitButton size="lg">Send message</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
