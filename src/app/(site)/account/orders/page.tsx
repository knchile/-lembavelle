import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { EmptyState, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Purchase history", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await requireUser({ next: "/account/orders" });
  const orders = await db
    .select()
    .from(schema.orders)
    .where(
      user.emailVerifiedAt
        ? or(eq(schema.orders.userId, user.id), sql`lower(${schema.orders.customerEmail}) = lower(${user.email})`)
        : eq(schema.orders.userId, user.id),
    )
    .orderBy(desc(schema.orders.createdAt))
    .limit(100);
  const items = orders.length
    ? await db.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, orders.map((o) => o.id)))
    : [];
  return (
    <div className="container-page py-12 md:py-16">
      <h1 className="mb-10 text-5xl text-forest">Purchase history</h1>
      {orders.length ? (
        <Table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Order</th>
              <th>Items</th>
              <th>Total</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                <td className="font-mono text-xs">{o.reference}</td>
                <td>
                  {items
                    .filter((i) => i.orderId === o.id)
                    .map((i) => i.titleSnapshot)
                    .join(", ")}
                </td>
                <td className="font-medium">{formatMoney(o.totalMinor, o.currency)}</td>
                <td>
                  <StatusBadge status={o.status} />
                </td>
                <td>
                  {o.status === "paid" && (
                    <a href={`/api/orders/${o.reference}/receipt`} download className="whitespace-nowrap text-forest underline">
                      Receipt (PDF)
                    </a>
                  )}
                  {o.userId === user.id && o.status !== "paid" && (
                    <Link href={`/checkout/${o.reference}`} className="text-forest underline">
                      {o.status === "failed" ? "Retry" : "View"}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState title="No purchases yet." />
      )}
    </div>
  );
}
