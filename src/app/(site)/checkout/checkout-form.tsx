"use client";

import { useState } from "react";
import { placeOrderAction } from "@/actions/checkout";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { COUNTRIES, cn } from "@/lib/utils";

export function CheckoutForm({
  defaults,
  methods,
  needsShipping,
  total,
}: {
  defaults: { name: string; email: string; phone: string; country: string };
  methods: string[];
  needsShipping: boolean;
  total: string;
}) {
  const [method, setMethod] = useState(methods.includes("mobile_money") ? "mobile_money" : "card");
  return (
    <ActionForm action={placeOrderAction} className="space-y-8">
      {(s) => {
        const v = (k: string, d = "") => s.values?.[k] ?? d;
        const e = (k: string) => s.fieldErrors?.[k];
        return (
          <>
            <section className="space-y-5">
              <h2 className="text-2xl text-forest">Your details</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Full name" htmlFor="name" required error={e("name")}>
                  <Input id="name" name="name" autoComplete="name" required defaultValue={v("name", defaults.name)} />
                </Field>
                <Field label="Email" htmlFor="email" required error={e("email")} hint="Your receipt and library access are linked to this email.">
                  <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={v("email", defaults.email)} />
                </Field>
                <Field label="Phone number" htmlFor="phone" required error={e("phone")}>
                  <Input id="phone" name="phone" type="tel" autoComplete="tel" required defaultValue={v("phone", defaults.phone)} />
                </Field>
                <Field label="Country" htmlFor="country" required>
                  <Select id="country" name="country" defaultValue={v("country", defaults.country)}>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </section>

            {needsShipping && (
              <section className="space-y-5 border-t hairline pt-8">
                <h2 className="text-2xl text-forest">Delivery address</h2>
                <Field label="Street address" htmlFor="shipLine1" required>
                  <Input id="shipLine1" name="shipLine1" required defaultValue={v("shipLine1")} />
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="City / town" htmlFor="shipCity" required>
                    <Input id="shipCity" name="shipCity" required defaultValue={v("shipCity")} />
                  </Field>
                  <Field label="Province" htmlFor="shipProvince">
                    <Input id="shipProvince" name="shipProvince" defaultValue={v("shipProvince")} />
                  </Field>
                </div>
                <Field label="Delivery notes" htmlFor="shipNotes">
                  <Textarea id="shipNotes" name="shipNotes" rows={2} defaultValue={v("shipNotes")} />
                </Field>
              </section>
            )}

            <section className="space-y-5 border-t hairline pt-8">
              <h2 className="text-2xl text-forest">Payment</h2>
              <input type="hidden" name="method" value={method} />
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
                {methods.includes("mobile_money") && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={method === "mobile_money"}
                    onClick={() => setMethod("mobile_money")}
                    className={cn("border p-4 text-left transition-colors", method === "mobile_money" ? "border-forest bg-forest text-ivory" : "hairline bg-white hover:border-forest")}
                  >
                    <span className="block font-medium">Mobile money</span>
                    <span className={cn("text-xs", method === "mobile_money" ? "text-ivory/70" : "text-ink-soft")}>MTN · Airtel · Zamtel</span>
                  </button>
                )}
                {methods.includes("card") && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={method === "card"}
                    onClick={() => setMethod("card")}
                    className={cn("border p-4 text-left transition-colors", method === "card" ? "border-forest bg-forest text-ivory" : "hairline bg-white hover:border-forest")}
                  >
                    <span className="block font-medium">Debit / credit card</span>
                    <span className={cn("text-xs", method === "card" ? "text-ivory/70" : "text-ink-soft")}>Visa · Mastercard (secure Lipila page)</span>
                  </button>
                )}
              </div>
              {method === "mobile_money" ? (
                <Field label="Mobile money number" htmlFor="momoNumber" error={e("momoNumber")} hint="You'll receive a prompt on this phone to approve the payment with your PIN.">
                  <Input id="momoNumber" name="momoNumber" type="tel" inputMode="tel" placeholder="097 123 4567" defaultValue={v("momoNumber", defaults.phone)} />
                </Field>
              ) : (
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field label="Billing address" htmlFor="address" error={e("address")} className="sm:col-span-3">
                    <Input id="address" name="address" defaultValue={v("address")} />
                  </Field>
                  <Field label="City" htmlFor="city" error={e("city")} className="sm:col-span-2">
                    <Input id="city" name="city" defaultValue={v("city")} />
                  </Field>
                  <Field label="Postal code" htmlFor="zip">
                    <Input id="zip" name="zip" defaultValue={v("zip", "10101")} />
                  </Field>
                </div>
              )}
            </section>

            <SubmitButton size="lg" className="w-full" pendingLabel="Starting secure payment…">
              Pay {total}
            </SubmitButton>
            <p className="text-center text-xs text-ink-soft">
              Your order is only confirmed after the payment is verified with Lipila. We never see or store your PIN or card number.
            </p>
          </>
        );
      }}
    </ActionForm>
  );
}
