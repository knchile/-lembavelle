import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { getSetting } from "@/server/settings";
import { renderReceiptPdf } from "./pdf";

export function receiptFilename(reference: string) {
  return `Lembavelle-receipt-${reference.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
}

/**
 * Build the PDF receipt for a PAID order from the database. Returns null for
 * an order that is not paid (a receipt must only ever confirm a verified
 * payment) or that does not exist.
 */
export async function buildOrderReceipt(orderId: string): Promise<{ filename: string; pdf: Buffer } | null> {
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!order || order.status !== "paid") return null;

  const [items, [payment], contactEmail] = await Promise.all([
    db
      .select({
        title: schema.orderItems.titleSnapshot,
        author: schema.books.authorName,
        format: schema.orderItems.format,
        quantity: schema.orderItems.quantity,
        unitMinor: schema.orderItems.unitPriceMinor,
        lineMinor: schema.orderItems.lineTotalMinor,
      })
      .from(schema.orderItems)
      .innerJoin(schema.books, eq(schema.books.id, schema.orderItems.bookId))
      .where(eq(schema.orderItems.orderId, order.id)),
    db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, "successful")))
      .orderBy(desc(schema.payments.confirmedAt))
      .limit(1),
    getSetting("contact_email"),
  ]);

  const pdf = await renderReceiptPdf({
    reference: order.reference,
    paidAt: order.paidAt ?? payment?.confirmedAt ?? order.updatedAt,
    currency: order.currency,
    customer: { name: order.customerName, email: order.customerEmail, phone: order.customerPhone },
    payment: {
      method: payment?.method ?? "mobile_money",
      operator: payment?.operator,
      accountNumber: payment?.accountNumber,
      transactionId: payment?.providerTransactionId ?? payment?.providerReference,
    },
    items: items.map((i) => ({ ...i, format: i.format === "physical" ? "physical" : "digital" })),
    subtotalMinor: order.subtotalMinor,
    discountMinor: order.discountMinor,
    totalMinor: order.totalMinor,
    contactEmail,
    siteUrl: env.appUrl,
  });
  return { filename: receiptFilename(order.reference), pdf: Buffer.from(pdf) };
}
