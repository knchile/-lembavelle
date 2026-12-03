import type { Metadata } from "next";
import Link from "next/link";
import { Minus, Plus, X } from "lucide-react";
import { getCart } from "@/server/cart";
import { removeCartItemAction, updateCartItemAction } from "@/actions/cart";
import { BookCover } from "@/components/books/book-cover";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const cart = await getCart();
  const unavailable = cart.lines.filter((l) => !l.available);
  return (
    <div className="container-page py-12 md:py-16">
      <h1 className="mb-10 text-5xl text-forest">Your cart</h1>
      {cart.lines.length === 0 ? (
        <EmptyState title="Your cart is empty." body="Discover something wonderful to read." action={<ButtonLink href="/discover">Explore books</ButtonLink>} />
      ) : (
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {unavailable.length > 0 && <Alert tone="warning" className="mb-6">Some items are no longer available and will not be included at checkout. Please remove them.</Alert>}
            <ul className="divide-y divide-forest/10 border-y hairline">
              {cart.lines.map((l) => (
                <li key={l.id} className={`grid grid-cols-[72px_1fr_auto] gap-5 py-6 ${l.available ? "" : "opacity-50"}`}>
                  <Link href={`/books/${l.slug}`}>
                    <BookCover title={l.title} author={l.authorName} coverUrl={l.coverUrl} sizes="72px" />
                  </Link>
                  <div className="min-w-0">
                    <Link href={`/books/${l.slug}`} className="font-display text-xl text-charcoal hover:text-forest">
                      {l.title}
                    </Link>
                    <p className="text-sm text-ink-soft">{l.authorName}</p>
                    <p className="eyebrow mt-2 text-[10px]">{l.format === "digital" ? "eBook · read online & download" : "Print edition"}</p>
                    {l.format === "physical" ? (
                      <div className="mt-3 inline-flex items-center border hairline">
                        <form action={updateCartItemAction}>
                          <input type="hidden" name="itemId" value={l.id} />
                          <input type="hidden" name="quantity" value={l.quantity - 1} />
                          <button className="h-8 w-8 hover:bg-cream" aria-label="Decrease quantity">
                            <Minus size={13} className="mx-auto" />
                          </button>
                        </form>
                        <span className="w-8 text-center text-sm">{l.quantity}</span>
                        <form action={updateCartItemAction}>
                          <input type="hidden" name="itemId" value={l.id} />
                          <input type="hidden" name="quantity" value={l.quantity + 1} />
                          <button className="h-8 w-8 hover:bg-cream disabled:opacity-40" aria-label="Increase quantity" disabled={l.quantity >= l.stockQuantity}>
                            <Plus size={13} className="mx-auto" />
                          </button>
                        </form>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-ink-soft">Qty 1 (digital)</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end justify-between">
                    <form action={removeCartItemAction}>
                      <input type="hidden" name="itemId" value={l.id} />
                      <button className="text-ink-soft hover:text-danger" aria-label={`Remove ${l.title}`}>
                        <X size={18} />
                      </button>
                    </form>
                    <p className="font-semibold text-forest">{formatMoney(l.lineTotalMinor, l.currency)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link href="/discover" className="mt-6 inline-block text-sm text-forest underline underline-offset-4">
              ← Continue shopping
            </Link>
          </div>
          <aside className="lg:col-span-4">
            <div className="border hairline bg-white p-6 lg:sticky lg:top-28">
              <p className="font-display text-2xl text-forest">Order summary</p>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Subtotal</dt>
                  <dd>{formatMoney(cart.subtotalMinor, cart.currency)}</dd>
                </div>
                <div className="flex justify-between border-t hairline pt-3 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="text-forest">{formatMoney(cart.subtotalMinor, cart.currency)}</dd>
                </div>
              </dl>
              <ButtonLink href="/checkout" size="lg" className="mt-6 w-full" aria-disabled={cart.subtotalMinor === 0}>
                Proceed to checkout
              </ButtonLink>
              <p className="mt-4 text-center text-xs text-ink-soft">Pay with MTN, Airtel or Zamtel mobile money, or Visa/Mastercard — secured by Lipila.</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
