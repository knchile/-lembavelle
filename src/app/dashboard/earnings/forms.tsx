"use client";

import { useState } from "react";
import { requestWithdrawalAction, updatePayoutAction } from "@/actions/author";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select } from "@/components/ui/input";

export function PayoutForm({ method, details }: { method: string | null; details: Record<string, string> | null }) {
  const [m, setM] = useState(method ?? "mobile_money");
  const d = details ?? {};
  return (
    <ActionForm action={updatePayoutAction} className="space-y-4">
      {(s) => (
        <>
          <Field label="Payout method" htmlFor="payoutMethod">
            <Select id="payoutMethod" name="payoutMethod" value={m} onChange={(e) => setM(e.target.value)}>
              <option value="mobile_money">Mobile money</option>
              <option value="bank">Bank transfer</option>
            </Select>
          </Field>
          {m === "mobile_money" ? (
            <>
              <Field label="Network" htmlFor="network">
                <Select id="network" name="network" defaultValue={d.network ?? "MTN"}>
                  <option>MTN</option>
                  <option>Airtel</option>
                  <option>Zamtel</option>
                </Select>
              </Field>
              <Field label="Registered name" htmlFor="accountName" error={s.fieldErrors?.accountName}>
                <Input id="accountName" name="accountName" defaultValue={d.accountName} required />
              </Field>
              <Field label="Mobile number" htmlFor="accountNumber" error={s.fieldErrors?.accountNumber}>
                <Input id="accountNumber" name="accountNumber" defaultValue={d.accountNumber} required />
              </Field>
            </>
          ) : (
            <>
              <Field label="Bank name" htmlFor="bankName" error={s.fieldErrors?.bankName}>
                <Input id="bankName" name="bankName" defaultValue={d.bankName} required />
              </Field>
              <Field label="Branch" htmlFor="branch">
                <Input id="branch" name="branch" defaultValue={d.branch} />
              </Field>
              <Field label="Account name" htmlFor="accountName" error={s.fieldErrors?.accountName}>
                <Input id="accountName" name="accountName" defaultValue={d.accountName} required />
              </Field>
              <Field label="Account number" htmlFor="accountNumber" error={s.fieldErrors?.accountNumber}>
                <Input id="accountNumber" name="accountNumber" defaultValue={d.accountNumber} required />
              </Field>
              <Field label="SWIFT code" htmlFor="swiftCode">
                <Input id="swiftCode" name="swiftCode" defaultValue={d.swiftCode} />
              </Field>
            </>
          )}
          <SubmitButton variant="secondary">Save payout details</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function WithdrawForm({ max, min, disabled }: { max: string; min: string; disabled: boolean }) {
  return (
    <ActionForm action={requestWithdrawalAction} className="space-y-4">
      {(s) => (
        <>
          <Field label="Amount (ZMW)" htmlFor="amount" hint={`Minimum ${min}. Available ${max}.`} error={s.fieldErrors?.amount}>
            <Input id="amount" name="amount" inputMode="decimal" required disabled={disabled} defaultValue={s.values?.amount} />
          </Field>
          <SubmitButton disabled={disabled}>Request withdrawal</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
