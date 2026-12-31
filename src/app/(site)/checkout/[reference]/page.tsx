import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { latestPayment, loadAuthorizedOrder } from "@/server/orders";
import { getSetting } from "@/server/settings";
import { ButtonLink } from "@/components/ui/button";
import { Alert, StatusBadge } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { StatusPoller } from "./status-poller";
import { RetryPaymentForm } from "./retry-form";
import { PixelEventTracker } from "@/components/analytics/pixel-event";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ t?: string; error?: string }>;
}) {
  const { reference } = await params;
  const { t, error } = await searchParams;
  const order = await loadAuthorizedOrder(reference, t);
  if (!order) notFound();
  const [items, payment, user, methods] = await Promise.all([
    db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id)),
    latestPayment(order.id),
    getCurrentUser(),
    getSetting("payment_methods"),
  ]);
  const paid = order.status === "paid";
  const failed = order.status === "failed" || order.status === "cancelled" || payment?.status === "failed";
  const waiting = !paid && !failed && payment && ["initiated", "pending", "unknown"].includes(payment.status);

  return (
    <div className="container-page max-w-3xl py-14 md:py-20">
      {/* Fired only when the server has confirmed payment (order.status from the database, set by the verified Lipila callback). */}
      {paid && (
        <PixelEventTracker
          event="Purchase"
          eventId={order.reference}
          onceKey={`purchase_${order.reference}`}
          params={{
            content_ids: items.map((i) => i.bookId),
            content_type: "product",
            num_items: items.reduce((n, i) => n + i.quantity, 0),
            value: order.totalMinor / 100,
            currency: order.currency,
          }}
        />
      )}
      <div className="border hairline bg-white p-6 sm:p-10">
        <div className="flex items-start gap-4">
          {paid ? <CheckCircle2 className="mt-1 shrink-0 text-success" size={32} /> : failed ? <XCircle className="mt-1 shrink-0 text-danger" size={32} /> : <Clock className="mt-1 shrink-0 text-warning" size={32} />}
          <div>
            <p className="eyebrow">Order {order.reference}</p>
            <h1 className="mt-2 text-4xl text-forest">
              {paid ? "Thank you — payment confirmed." : failed ? "Payment not completed." : "Complete your payment."}
            </h1>
            <p className="mt-3 text-ink-soft">
              {paid
                ? `A receipt has been sent to ${order.customerEmail}. Your books are ready in your library.`
                : failed
                  ? payment?.providerMessage || "The payment was declined or cancelled. You can try again below."
                  : payment?.method === "mobile_money"
                    ? `A payment prompt was sent to ${payment.accountNumber ?? "your phone"}. Enter your mobile money PIN to approve ${formatMoney(order.totalMinor, order.currency)}.${payment.operator && /mtn/i.test(payment.operator) ? " No prompt after a minute? Dial *115# to approve it." : ""}`
                    : "Waiting for your payment to be confirmed."}
            </p>
          </div>
        </div>

        {error && !paid && <Alert tone="error" className="mt-6">{error}</Alert>}
        {waiting && (
          <div className="mt-6">
            <StatusPoller reference={order.reference} token={t} initial={order.status} />
            {payment?.redirectUrl && (
              <a href={payment.redirectUrl} className="mt-3 inline-block text-sm text-forest underline">
                Return to the secure card payment page
              </a>
            )}
          </div>
        )}

        <ul className="mt-8 divide-y divide-forest/10 border-y hairline text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between py-3">
              <span>
                {i.titleSnapshot} {i.format === "physical" && <span className="text-ink-soft">(print × {i.quantity})</span>}
              </span>
              <span>{formatMoney(i.lineTotalMinor, order.currency)}</span>
            </li>
          ))}
          <li className="flex justify-between py-3 font-semibold">
            <span>Total</span>
            <span className="text-forest">{formatMoney(order.totalMinor, order.currency)}</span>
          </li>
        </ul>
        <p className="mt-4 flex items-center gap-2 text-xs text-ink-soft">
          Order status: <StatusBadge status={order.status} /> {payment && <>· Payment: <StatusBadge status={payment.status} /></>}
        </p>

        {paid && (
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <ButtonLink href="/library">Open my library</ButtonLink>
            ) : (
              <>
                <ButtonLink href={`/register?email=${encodeURIComponent(order.customerEmail)}`}>Create an account to read</ButtonLink>
                <ButtonLink href="/sign-in?next=/library" variant="secondary">
                  Sign in
                </ButtonLink>
              </>
            )}
          </div>
        )}
        {paid && !user && (
          <p className="mt-4 text-xs text-ink-soft">Register or sign in with {order.customerEmail} and verify the address — your purchased books will appear in your library automatically.</p>
        )}

        {!paid && (failed || (payment && payment.status !== "pending") || !payment) && (
          <div className="mt-8 border-t hairline pt-8">
            <p className="mb-4 font-display text-2xl text-forest">Try paying again</p>
            <RetryPaymentForm reference={order.reference} token={t} phone={order.customerPhone} methods={methods} />
          </div>
        )}
      </div>
    </div>
  );
}
