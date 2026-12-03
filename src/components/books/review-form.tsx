"use client";

import { useState } from "react";
import { submitReviewAction } from "@/actions/reader";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Textarea } from "@/components/ui/input";

export function ReviewForm({ bookId, existing }: { bookId: string; existing?: { rating: number; title: string | null; body: string } }) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  return (
    <ActionForm action={submitReviewAction} className="space-y-4 border hairline bg-white p-6">
      {(s) => (
        <>
          <p className="font-display text-xl text-forest">{existing ? "Edit your review" : "Write a review"}</p>
          <input type="hidden" name="bookId" value={bookId} />
          <input type="hidden" name="rating" value={rating || ""} />
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium">Your rating</legend>
            <div className="flex gap-1" role="radiogroup">
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={rating === i}
                  aria-label={`${i} star${i > 1 ? "s" : ""}`}
                  onClick={() => setRating(i)}
                  className={`text-2xl leading-none transition-colors ${i <= rating ? "text-forest" : "text-sage/60"}`}
                >
                  ★
                </button>
              ))}
            </div>
            {s.fieldErrors?.rating && <p className="mt-1 text-xs text-danger">{s.fieldErrors.rating}</p>}
          </fieldset>
          <Field label="Headline" htmlFor="rv-title">
            <Input id="rv-title" name="title" maxLength={160} defaultValue={s.values?.title ?? existing?.title ?? ""} />
          </Field>
          <Field label="Your review" htmlFor="rv-body" required error={s.fieldErrors?.body}>
            <Textarea id="rv-body" name="body" required maxLength={4000} defaultValue={s.values?.body ?? existing?.body} />
          </Field>
          <SubmitButton>{existing ? "Update review" : "Publish review"}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
