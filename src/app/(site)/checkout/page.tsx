import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { getCart } from "@/server/cart";
import { getSetting } from "@/server/settings";
import { isLipilaConfigured } from "@/server/payments/lipila";
import { BookCover } from "@/components/books/book-cover";
import { Alert } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { CheckoutForm } from "./checkout-form";
import { PixelEventTracker } from "@/components/analytics/pixel-event";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const [cart, user, methods] = await Promise.all([getCart(), getCurrentUser(), getSetting("payment_methods")]);
  const lines = cart.lines.filter((l) => l.available);
  if (lines.length === 0) redirect("/cart");
  const total = formatMoney(cart.subtotalMinor, cart.currency);
  return (
    <div className="container-page py-12 md:py-16">
      <PixelEventTracker
        event="InitiateCheckout"
        params={{
          content_ids: lines.map((l) => l.bookId),
          content_type: "product",
          num_items: lines.reduce((n, l) => n + (l.quantity ?? 1), 0),
          value: cart.subtotalMinor / 100,
          currency: cart.currency,
        }}
      />
      <h1 className="mb-2 text-5xl text-forest">Checkout</h1>
      {!user && (
        <p className="mb-8 text-sm text-ink-soft">
          Checking out as a guest.{" "}
          <Link href="/sign-in?next=/checkout" className="text-forest underline underline-offset-4">
            Sign in
          </Link>{" "}
          to save this purchase to your account straight away — or create an account later with the same email.
        </p>
      )}
      {!isLipilaConfigured() && (
        <Alert tone="warning" className="mb-8">
          Online payments are not yet configured on this site (missing Lipila credentials). Orders cannot be paid until an administrator completes the payment setup.
        </Alert>
      )}
      <div className="mt-8 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <CheckoutForm
            defaults={{ name: user?.fullName ?? "", email: user?.email ?? "", phone: user?.phone ?? "", country: user?.country ?? "ZM" }}
            methods={methods}
            needsShipping={lines.some((l) => l.format === "physical")}
            total={total}
          />
        </div>
        <aside className="lg:col-span-4 lg:col-start-9">
          <div className="border hairline bg-white p-6 lg:sticky lg:top-28">
            <p className="font-display text-2xl text-forest">Your order</p>
            <ul className="mt-5 space-y-4">
              {lines.map((l) => (
                <li key={l.id} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 text-sm">
                  <BookCover title={l.title} author={l.authorName} coverUrl={l.coverUrl} sizes="44px" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{l.title}</p>
                    <p className="text-xs text-ink-soft">{l.format === "digital" ? "eBook" : `Print × ${l.quantity}`}</p>
                  </div>
                  <span>{formatMoney(l.lineTotalMinor, l.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex justify-between border-t hairline pt-4 font-semibold">
              <span>Total</span>
              <span className="text-forest">{total}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
