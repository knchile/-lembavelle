import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sha256 } from "@/lib/crypto";
import { getCurrentUser, isAdminRole } from "./auth";

/** Load an order if the viewer may see it: owner, admin, or holder of the guest access token. */
export async function loadAuthorizedOrder(reference: string, token?: string | null) {
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.reference, reference));
  if (!order) return null;
  const user = await getCurrentUser();
  const ok =
    (user && (order.userId === user.id || isAdminRole(user.role))) ||
    (token && order.accessTokenHash && order.accessTokenHash === sha256(token));
  return ok ? order : null;
}

export async function latestPayment(orderId: string) {
  const [p] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.orderId, orderId))
    .orderBy(desc(schema.payments.createdAt))
    .limit(1);
  return p ?? null;
}
