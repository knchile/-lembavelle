import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser, isAdminRole } from "@/server/auth";
import { audit } from "@/server/audit";
import { minorToDecimalString } from "@/lib/money";

/** RFC 4180 CSV, with formula-injection protection for spreadsheet apps. */
function csv(rows: (string | number | null | undefined)[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          let s = v === null || v === undefined ? "" : String(v);
          if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\r\n");
}

const money = (n: number | null | undefined) => (n === null || n === undefined ? "" : minorToDecimalString(n));
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : "");

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !isAdminRole(user.role)) return new NextResponse("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  let rows: (string | number | null)[][];

  if (type === "subscribers") {
    const data = await db.select().from(schema.newsletterSubscribers).orderBy(desc(schema.newsletterSubscribers.createdAt));
    rows = [["email", "name", "status", "subscribed_at"], ...data.map((s) => [s.email, s.name, s.status, iso(s.createdAt)])];
  } else if (type === "orders") {
    const status = url.searchParams.get("status");
    const valid = ["pending", "awaiting_payment", "paid", "failed", "cancelled", "refunded"] as const;
    const data = await db
      .select()
      .from(schema.orders)
      .where(status && (valid as readonly string[]).includes(status) ? eq(schema.orders.status, status as (typeof valid)[number]) : undefined)
      .orderBy(desc(schema.orders.createdAt))
      .limit(50000);
    rows = [
      ["reference", "status", "customer_name", "customer_email", "customer_phone", "country", "currency", "total", "created_at", "paid_at"],
      ...data.map((o) => [o.reference, o.status, o.customerName, o.customerEmail, o.customerPhone, o.customerCountry, o.currency, money(o.totalMinor), iso(o.createdAt), iso(o.paidAt)]),
    ];
  } else if (type === "sales") {
    const e = schema.authorEarnings;
    const data = await db
      .select({ e, title: schema.books.title, author: schema.users.fullName, qty: schema.orderItems.quantity, format: schema.orderItems.format })
      .from(e)
      .innerJoin(schema.books, eq(schema.books.id, e.bookId))
      .innerJoin(schema.users, eq(schema.users.id, e.authorId))
      .innerJoin(schema.orderItems, eq(schema.orderItems.id, e.orderItemId))
      .orderBy(desc(e.createdAt))
      .limit(100000);
    rows = [
      ["date", "order_reference", "payment_reference", "book", "author", "format", "quantity", "currency", "gross", "commission_pct", "platform_commission", "author_earning", "available_at", "status"],
      ...data.map(({ e: r, title, author, qty, format }) => [
        iso(r.createdAt), r.orderReference, r.paymentReference, title, author, format, qty, r.currency,
        money(r.grossMinor), r.commissionBps / 100, money(r.platformCommissionMinor), money(r.authorEarningMinor), iso(r.availableAt), r.paymentStatus,
      ]),
    ];
  } else if (type === "withdrawals") {
    const w = schema.withdrawalRequests;
    const data = await db
      .select({ w, author: schema.users.fullName, email: schema.users.email })
      .from(w)
      .innerJoin(schema.users, eq(schema.users.id, w.authorId))
      .orderBy(desc(w.createdAt));
    rows = [
      ["requested_at", "author", "email", "currency", "amount", "method", "status", "payout_reference", "processed_at", "note"],
      ...data.map(({ w: r, author, email }) => [iso(r.createdAt), author, email, r.currency, money(r.amountMinor), r.payoutMethod, r.status, r.payoutReference, iso(r.processedAt), r.adminNote]),
    ];
  } else {
    return new NextResponse("Unknown export type", { status: 400 });
  }

  await audit({ actorId: user.id, action: `export.${type}`, entityType: "export", details: { rows: rows.length - 1 } });
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + csv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="lembavelle-${type}-${stamp}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}

