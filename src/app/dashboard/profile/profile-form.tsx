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
            <Field label="Author photograph" hint="A clear, friendly photo of your face works best. Square, JPG or PNG, up to 5 MB.">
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
              <Input id="website" name="website" inputMode="url" autoCapitalize="none" placeholder="www.yourwebsite.com" defaultValue={v("website", profile.website)} />
            </Field>
            <div>
              <p className="text-sm font-medium text-forest">Social media</p>
              <p className="text-xs text-ink-soft">Paste the link to your page, or just type your @username. Leave blank any you don&apos;t use.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {(["facebook", "instagram", "x", "linkedin", "tiktok", "youtube"] as const).map((k) => (
                <Field key={k} label={k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} htmlFor={k} error={s.fieldErrors?.[k]}>
                  <Input id={k} name={k} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder={k === "facebook" ? "facebook.com/yourpage" : "@username"} defaultValue={v(k, profile.socialLinks?.[k])} />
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
