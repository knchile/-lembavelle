"use client";

import { recordManualPayoutAction } from "@/actions/admin";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select } from "@/components/ui/input";

/** Admin form: record a payout already sent to an author outside the request flow. */
export function RecordPayoutForm({
  authorId,
  defaultAmount,
  defaultMethod,
  today,
}: {
  authorId: string;
  defaultAmount: string;
  defaultMethod: "bank" | "mobile_money";
  today: string;
}) {
  return (
    <ActionForm action={recordManualPayoutAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {(s) => (
        <>
          <input type="hidden" name="authorId" value={authorId} />
          <Field label="Amount paid (ZMW)" htmlFor="mp-amount" required error={s.fieldErrors?.amount}>
            <Input id="mp-amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} />
          </Field>
          <Field label="Paid on" htmlFor="mp-date" required error={s.fieldErrors?.paidOn}>
            <Input id="mp-date" name="paidOn" type="date" required defaultValue={today} />
          </Field>
          <Field label="Paid by" htmlFor="mp-method" required>
            <Select id="mp-method" name="payoutMethod" defaultValue={defaultMethod}>
              <option value="mobile_money">Mobile money</option>
              <option value="bank">Bank transfer</option>
              <option value="other">Cash or other</option>
            </Select>
          </Field>
          <Field label="Network (mobile money)" htmlFor="mp-network">
            <Select id="mp-network" name="network" defaultValue="">
              <option value="">—</option>
              <option value="MTN">MTN</option>
              <option value="Airtel">Airtel</option>
              <option value="Zamtel">Zamtel</option>
            </Select>
          </Field>
          <Field label="Transaction reference" htmlFor="mp-ref" required error={s.fieldErrors?.reference} hint="From your MTN/Airtel SMS or bank statement.">
            <Input id="mp-ref" name="reference" required maxLength={128} />
          </Field>
          <Field label="Note (optional)" htmlFor="mp-note">
            <Input id="mp-note" name="note" maxLength={500} placeholder="e.g. Sales up to 27 Dec" />
          </Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <SubmitButton pendingLabel="Recording…" confirm="Record this payout? It will be deducted from the author's balance and they'll be notified.">
              Record payout
            </SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
