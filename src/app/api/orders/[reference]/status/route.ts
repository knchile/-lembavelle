import { NextResponse } from "next/server";
import { latestPayment, loadAuthorizedOrder } from "@/server/orders";
import { verifyPayment } from "@/server/payments/service";
import { rateLimit } from "@/server/rate-limit";

/**
 * Polled by the order status page. Payment state is ALWAYS re-verified
 * server-side with Lipila; the browser never decides whether an order is paid.
 */
export async function GET(req: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const token = new URL(req.url).searchParams.get("t");
  const order = await loadAuthorizedOrder(reference, token);
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let payment = await latestPayment(order.id);
  if (
    order.status !== "paid" &&
    payment &&
    ["initiated", "pending", "unknown"].includes(payment.status) &&
    (!payment.lastCheckedAt || Date.now() - payment.lastCheckedAt.getTime() > 5000) &&
    (await rateLimit(`poll:${order.id}`, 40, 600))
  ) {
    await verifyPayment(payment.id, "poll");
    payment = await latestPayment(order.id);
  }
  const fresh = await loadAuthorizedOrder(reference, token);
  return NextResponse.json(
    {
      orderStatus: fresh?.status ?? order.status,
      paymentStatus: payment?.status ?? null,
      message: payment?.providerMessage ?? null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
