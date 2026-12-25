import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser, isStaffRole } from "@/server/auth";
import { buildOrderReceipt } from "@/server/receipt";

export const runtime = "nodejs";

/**
 * PDF receipt for a paid order. Available to the buyer (by account, or by a
 * verified account with the order's email address, matching the purchase
 * history page) and to staff. Everyone else gets 404.
 */
export async function GET(_: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!/^[A-Z0-9-]{6,40}$/.test(reference)) return notFound();
  const user = await getCurrentUser();
  if (!user) return notFound();
  const [order] = await db
    .select({ id: schema.orders.id, userId: schema.orders.userId, email: schema.orders.customerEmail })
    .from(schema.orders)
    .where(eq(schema.orders.reference, reference));
  if (!order) return notFound();
  const isBuyer =
    order.userId === user.id || (Boolean(user.emailVerifiedAt) && order.email.toLowerCase() === user.email.toLowerCase());
  if (!isBuyer && !isStaffRole(user.role)) return notFound();

  const receipt = await buildOrderReceipt(order.id);
  if (!receipt) return notFound();
  return new NextResponse(new Uint8Array(receipt.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${receipt.filename}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
