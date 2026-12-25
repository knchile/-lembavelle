import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { updateFulfillmentAction, verifyPaymentNowAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { SubmitButton } from "@/components/forms/submit-button";
import { Select } from "@/components/ui/input";
import { Card, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { countryName, formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../../guard";

export default async function AdminOrderPage({ params }: { params: Promise<{ reference: string }> }) {
  await requireAdmin();
  const { reference } = await params;
  if (!/^[A-Z0-9-]{6,40}$/.test(reference)) notFound();
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.reference, reference));
  if (!order) notFound();
  const [items, payments] = await Promise.all([
    db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id)),
    db.select().from(schema.payments).where(eq(schema.payments.orderId, order.id)).orderBy(desc(schema.payments.createdAt)),
  ]);
  const events = payments.length
    ? await db.select().from(schema.paymentEvents).where(inArray(schema.paymentEvents.paymentId, payments.map((p) => p.id))).orderBy(desc(schema.paymentEvents.createdAt)).limit(50)
    : [];
  const ship = order.shippingAddress;

  return (
    <>
      <PageHeader title={`Order ${order.reference}`} description={<span className="flex items-center gap-2"><StatusBadge status={order.status} /> created {formatDateTime(order.createdAt)}{order.paidAt && ` · paid ${formatDateTime(order.paidAt)}`}</span>}
        actions={order.status === "paid" ? <a href={`/api/orders/${order.reference}/receipt`} download className="text-sm text-forest underline">Download receipt (PDF)</a> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 text-sm">
          <h2 className="mb-3 text-xl text-forest">Customer</h2>
          <p>{order.customerName}</p>
          <p>{order.customerEmail}</p>
          <p>{order.customerPhone}</p>
          <p>{countryName(order.customerCountry)}</p>
          {order.userId ? <Link className="mt-2 inline-block text-forest underline" href={`/admin/users/${order.userId}`}>View account</Link> : <p className="mt-2 text-ink-soft">Guest checkout</p>}
        </Card>
        {ship && (
          <Card className="p-6 text-sm">
            <h2 className="mb-3 text-xl text-forest">Shipping address</h2>
            {Object.entries(ship).filter(([, v]) => v).map(([k, v]) => <p key={k}><span className="text-ink-soft capitalize">{k}:</span> {v}</p>)}
          </Card>
        )}
      </div>

      <h2 className="mb-4 mt-10 text-2xl text-forest">Items</h2>
      <Table>
        <thead><tr><th>Title</th><th>Format</th><th>Qty</th><th>Unit</th><th>Line total</th><th>Fulfilment</th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td><Link href={`/admin/books/${i.bookId}`} className="text-forest hover:underline">{i.titleSnapshot}</Link></td>
              <td className="capitalize">{i.format}</td>
              <td>{i.quantity}</td>
              <td>{formatMoney(i.unitPriceMinor, order.currency)}</td>
              <td>{formatMoney(i.lineTotalMinor, order.currency)}</td>
              <td>
                {i.format === "physical" && order.status === "paid" ? (
                  <form action={updateFulfillmentAction} className="flex items-center gap-2">
                    <input type="hidden" name="itemId" value={i.id} />
                    <Select name="status" defaultValue={i.fulfillmentStatus === "not_required" ? "pending" : i.fulfillmentStatus} className="h-9 w-32 text-sm">
                      <option value="pending">Pending</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                    </Select>
                    <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                  </form>
                ) : (
                  <StatusBadge status={i.fulfillmentStatus} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={4} className="text-right font-medium">Total</td><td className="font-semibold">{formatMoney(order.totalMinor, order.currency)}</td><td /></tr></tfoot>
      </Table>

      <h2 className="mb-4 mt-10 text-2xl text-forest">Payment attempts</h2>
      {payments.length ? (
        <Table>
          <thead><tr><th>Lipila reference</th><th>Method</th><th>Amount</th><th>Status</th><th>Provider message</th><th>Created</th><th /></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">{p.providerReference}<div className="text-ink-soft">{p.environment}{p.providerTransactionId ? ` · ${p.providerTransactionId}` : ""}</div></td>
                <td>{p.method === "mobile_money" ? `Mobile money ${p.operator ?? ""}` : "Card"}<div className="text-xs text-ink-soft">{p.accountNumber}</div></td>
                <td>{formatMoney(p.amountMinor, p.currency)}</td>
                <td><StatusBadge status={p.status} /></td>
                <td className="max-w-[220px] text-xs text-ink-soft">{p.providerMessage ?? "—"}</td>
                <td className="whitespace-nowrap">{formatDateTime(p.createdAt)}</td>
                <td>
                  {p.status !== "successful" && (
                    <form action={verifyPaymentNowAction}>
                      <input type="hidden" name="paymentId" value={p.id} />
                      <SubmitButton size="sm" variant="secondary" pendingLabel="Checking…">Re-check with Lipila</SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-sm text-ink-soft">No payment attempts.</p>
      )}

      {events.length > 0 && (
        <>
          <h2 className="mb-4 mt-10 text-2xl text-forest">Payment event log</h2>
          <Table>
            <thead><tr><th>Time</th><th>Source</th><th>Status</th><th>Signature</th><th>Note</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                  <td>{e.source}</td>
                  <td>{e.status ?? "—"}</td>
                  <td>{e.signatureValid === null ? "n/a" : e.signatureValid ? "valid" : "INVALID"}</td>
                  <td className="text-xs text-ink-soft">{e.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </>
  );
}
