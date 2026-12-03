"use client";

import { subscribeNewsletterAction } from "@/actions/public";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";

const INTERESTS = [
  ["new_books", "New books"],
  ["featured_authors", "Featured authors"],
  ["literary_news", "Literary news"],
  ["offers", "Exclusive offers"],
];

export function NewsletterForm({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const dark = tone === "dark";
  return (
    <ActionForm action={subscribeNewsletterAction} resetOnSuccess className="w-full">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="nl-email" className="sr-only">
          Email address
        </label>
        <input
          id="nl-email"
          name="email"
          type="email"
          required
          placeholder="Your email address"
          className={`h-12 flex-1 rounded-[2px] border px-4 text-[15px] focus:outline-none ${dark ? "border-ivory/30 bg-transparent text-ivory placeholder:text-sage focus:border-ivory" : "border-forest/20 bg-white focus:border-forest"}`}
        />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <SubmitButton variant={dark ? "light" : "primary"} size="lg" pendingLabel="Subscribing…">
          Subscribe
        </SubmitButton>
      </div>
      <fieldset className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        <legend className="sr-only">Interests</legend>
        {INTERESTS.map(([v, l]) => (
          <label key={v} className={`flex items-center gap-2 text-xs ${dark ? "text-ivory/75" : "text-ink-soft"}`}>
            <input type="checkbox" name="interests" value={v} defaultChecked className="accent-sage" />
            {l}
          </label>
        ))}
      </fieldset>
    </ActionForm>
  );
}
