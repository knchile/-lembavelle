"use client";

import { useState } from "react";
import { retryPaymentAction } from "@/actions/checkout";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select } from "@/components/ui/input";

export function RetryPaymentForm({ reference, token, phone, methods }: { reference: string; token?: string; phone: string; methods: string[] }) {
  const [method, setMethod] = useState(methods[0] ?? "mobile_money");
  return (
    <ActionForm action={retryPaymentAction} className="space-y-4">
      {(s) => (
        <>
          <input type="hidden" name="reference" value={reference} />
          <input type="hidden" name="t" value={token ?? ""} />
          <Field label="Payment method" htmlFor="retry-method">
            <Select id="retry-method" name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
              {methods.includes("mobile_money") && <option value="mobile_money">Mobile money</option>}
              {methods.includes("card") && <option value="card">Card</option>}
            </Select>
          </Field>
          {method === "mobile_money" ? (
            <Field label="Mobile money number" htmlFor="retry-momo" error={s.fieldErrors?.momoNumber}>
              <Input id="retry-momo" name="momoNumber" type="tel" defaultValue={s.values?.momoNumber ?? phone} />
            </Field>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Billing address" htmlFor="retry-address">
                <Input id="retry-address" name="address" required />
              </Field>
              <Field label="City" htmlFor="retry-city">
                <Input id="retry-city" name="city" required />
              </Field>
            </div>
          )}
          <SubmitButton pendingLabel="Starting payment…">Pay now</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
