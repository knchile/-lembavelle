"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { sha256 } from "@/lib/crypto";
import { clientIp } from "@/lib/request";
import { getCurrentUser } from "@/server/auth";
import { clearCart, getCart } from "@/server/cart";
import { normalizeZambianMsisdn } from "@/server/payments/lipila";
import { CheckoutError, createOrderFromCart, initiatePayment } from "@/server/payments/service";
import { rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

const customerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(160),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number."),
  country: z.string().min(2).max(5),
  method: z.enum(["mobile_money", "card"]),
  momoNumber: z.string().optional(),
  city: z.string().trim().max(80).optional(),
  address: z.string().trim().max(200).optional(),
  zip: z.string().trim().max(20).optional(),
  shipLine1: z.string().trim().max(200).optional(),
  shipCity: z.string().trim().max(80).optional(),
  shipProvince: z.string().trim().max(80).optional(),
  shipNotes: z.string().trim().max(300).optional(),
});

function paymentFieldErrors(d: z.infer<typeof customerSchema>) {
  const errors: Record<string, string> = {};
  let msisdn: string | null = null;
  if (d.method === "mobile_money") {
    msisdn = normalizeZambianMsisdn(d.momoNumber || d.phone);
    if (!msisdn) errors.momoNumber = "Enter a valid Zambian MTN, Airtel or Zamtel number, e.g. 0971234567.";
  } else {
    if (!d.city) errors.city = "City is required for card payments.";
    if (!d.address) errors.address = "Address is required for card payments.";
  }
  return { errors, msisdn };
}

export async function placeOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!(await rateLimit(`checkout:${ip}`, 15, 900))) return fail("Too many checkout attempts. Please wait a few minutes.", fd);
  const parsed = customerSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  const d = parsed.data;
  const { errors, msisdn } = paymentFieldErrors(d);
  if (Object.keys(errors).length) return fail("Please correct the highlighted fields.", fd, errors);

  const user = await getCurrentUser();
  const cart = await getCart();
  if (!cart.id || cart.lines.length === 0) return fail("Your cart is empty.");

  try {
    const { order, accessToken } = await createOrderFromCart({
      cartId: cart.id,
      userId: user?.id ?? null,
      customer: {
        name: d.name,
        email: d.email,
        phone: d.phone,
        country: d.country,
        shippingAddress: d.shipLine1
          ? { line1: d.shipLine1, city: d.shipCity ?? "", province: d.shipProvince ?? "", notes: d.shipNotes ?? "" }
          : null,
      },
    });
    await clearCart(cart.id);
    await audit({ actorId: user?.id, action: "order.created", entityType: "order", entityId: order.id, details: { reference: order.reference, totalMinor: order.totalMinor } });
    const statusUrl = `/checkout/${order.reference}?t=${encodeURIComponent(accessToken)}`;
    try {
      const { redirectUrl } = await initiatePayment({
        orderId: order.id,
        method: d.method,
        msisdn: msisdn ?? undefined,
        accessToken,
        card: { city: d.city ?? "", address: d.address ?? "", zip: d.zip ?? "" },
      });
      return { ok: true, redirectTo: redirectUrl ?? statusUrl };
    } catch (e) {
      // The order exists; send the buyer to the status page to retry payment.
      const msg = e instanceof CheckoutError ? e.message : "Payment could not be started.";
      return { ok: true, redirectTo: `${statusUrl}&error=${encodeURIComponent(msg)}` };
    }
  } catch (e) {
    if (e instanceof CheckoutError) return fail(e.message, fd);
    throw e;
  }
}

/** Retry payment for an existing unpaid order (from the order status page). */
export async function retryPaymentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!(await rateLimit(`retry:${ip}`, 10, 900))) return fail("Too many attempts. Please wait a few minutes.");
  const reference = String(fd.get("reference") ?? "");
  const token = String(fd.get("t") ?? "");
  const user = await getCurrentUser();
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.reference, reference));
  const authorized = order && ((user && order.userId === user.id) || (token && order.accessTokenHash === sha256(token)));
  if (!order || !authorized) return fail("Order not found.");
  if (order.status === "paid") return { ok: true, message: "This order is already paid." };

  const method = fd.get("method") === "card" ? "card" : "mobile_money";
  const msisdn = method === "mobile_money" ? normalizeZambianMsisdn(String(fd.get("momoNumber") ?? "")) : null;
  if (method === "mobile_money" && !msisdn) return fail("Enter a valid Zambian mobile money number.", fd, { momoNumber: "Invalid number." });

  // Don't start a new attempt while one is still awaiting the customer's PIN.
  const [live] = await db
    .select({ id: schema.payments.id, createdAt: schema.payments.createdAt })
    .from(schema.payments)
    .where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, "pending")))
    .limit(1);
  if (live && Date.now() - live.createdAt.getTime() < 90_000) {
    return fail("A payment request is still waiting for approval on your phone. Please wait a moment.");
  }
  try {
    const { redirectUrl } = await initiatePayment({
      orderId: order.id,
      method,
      msisdn: msisdn ?? undefined,
      accessToken: token,
      card: { city: String(fd.get("city") ?? ""), address: String(fd.get("address") ?? ""), zip: String(fd.get("zip") ?? "") },
    });
    if (redirectUrl) return { ok: true, redirectTo: redirectUrl };
    return { ok: true, message: method === "mobile_money" ? "Check your phone and enter your PIN to approve the payment." : "Payment started." };
  } catch (e) {
    return fail(e instanceof CheckoutError ? e.message : "Payment could not be started.");
  }
}
