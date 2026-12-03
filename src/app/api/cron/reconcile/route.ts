import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { reconcilePendingPayments } from "@/server/payments/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Reconciles pending/unknown payments with Lipila (missed webhooks, closed
 * browser tabs). Scheduled by vercel.json; protected by CRON_SECRET.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const results = await reconcilePendingPayments(25);
  return NextResponse.json({ checked: results.length, results });
}
