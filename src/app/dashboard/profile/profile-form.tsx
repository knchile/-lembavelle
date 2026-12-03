"use client";

import { updateAuthorProfileAction } from "@/actions/author";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageUpload } from "@/components/forms/uploads";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { COUNTRIES } from "@/lib/utils";

type Profile = {
  penName: string | null;
  introduction: string | null;
  biography: string | null;
  country: string;
  website: string | null;
  photoUrl: string | null;
  socialLinks: Record<string, string>;
};

export function ProfileForm({ profile }: { profile: Profile }) {
  return (
    <ActionForm action={updateAuthorProfileAction} className="space-y-6">
      {(s) => {
        const v = (k: string, d: string | null | undefined) => s.values?.[k] ?? d ?? "";
        return (
          <>
            <Field label="Author photograph">
              <ImageUpload name="photoUrl" purpose="author_photo" aspect="square" defaultValue={profile.photoUrl} label="Upload photo" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Pen name" htmlFor="penName" hint="Leave blank to use your full name.">
                <Input id="penName" name="penName" defaultValue={v("penName", profile.penName)} />
              </Field>
              <Field label="Country" htmlFor="country">
                <Select id="country" name="country" defaultValue={v("country", profile.country)}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Author introduction" htmlFor="introduction" hint="One or two sentences, shown on cards (max 300 characters).">
              <Textarea id="introduction" name="introduction" maxLength={300} rows={2} defaultValue={v("introduction", profile.introduction)} />
            </Field>
            <Field label="Biography" htmlFor="biography" hint="Supports **bold**, *italic* and paragraphs.">
              <Textarea id="biography" name="biography" rows={8} defaultValue={v("biography", profile.biography)} />
            </Field>
            <Field label="Website" htmlFor="website" error={s.fieldErrors?.website}>
              <Input id="website" name="website" type="url" placeholder="https://" defaultValue={v("website", profile.website)} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              {(["facebook", "instagram", "x", "linkedin", "tiktok", "youtube"] as const).map((k) => (
                <Field key={k} label={k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} htmlFor={k} error={s.fieldErrors?.[k]}>
                  <Input id={k} name={k} type="url" placeholder="https://" defaultValue={v(k, profile.socialLinks?.[k])} />
                </Field>
              ))}
            </div>
            <SubmitButton>Save profile</SubmitButton>
          </>
        );
      }}
    </ActionForm>
  );
}
