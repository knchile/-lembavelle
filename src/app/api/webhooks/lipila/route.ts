import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { lipilaConfig, verifyWebhookSignature } from "@/server/payments/lipila";
import { verifyPayment } from "@/server/payments/service";

export const dynamic = "force-dynamic";

/**
 * Lipila callback endpoint.
 *
 * 1. Read the RAW body (signatures are computed over exact bytes).
 * 2. Verify the HMAC signature when a webhook secret is configured.
 * 3. Deduplicate by `webhook-id`.
 * 4. NEVER trust the payload's status: always re-verify with Lipila's
 *    status endpoint before fulfilling (verifyPayment does this).
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  const headers = {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
  };
  const cfg = lipilaConfig();
  const verification = verifyWebhookSignature(raw, headers);
  const secretConfigured = Boolean(cfg.webhookSecret);

  let payload: Record<string, unknown> | null = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    payload = null;
  }

  // With a secret configured, reject anything not properly signed.
  if (secretConfigured && !verification.ok) {
    await db.insert(schema.paymentEvents).values({
      source: "webhook",
      signatureValid: false,
      status: "rejected",
      payload: payload ?? { raw: raw.slice(0, 2000) },
      note: verification.reason,
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Lipila documents two shapes: the flat callback body ({ referenceId, status, … })
  // and the Standard Webhooks envelope ({ type, data: { referenceId, … } }).
  const body =
    payload && typeof payload.data === "object" && payload.data !== null && !("referenceId" in payload)
      ? (payload.data as Record<string, unknown>)
      : payload;
  const referenceId = typeof body?.referenceId === "string" ? body.referenceId.slice(0, 64) : null;
  const [payment] = referenceId
    ? await db.select().from(schema.payments).where(eq(schema.payments.providerReference, referenceId))
    : [];

  // Idempotency: the same signed event is processed at most once.
  if (headers.id) {
    const inserted = await db
      .insert(schema.paymentEvents)
      .values({
        paymentId: payment?.id ?? null,
        source: "webhook",
        externalEventId: headers.id.slice(0, 128),
        signatureValid: secretConfigured ? true : null,
        status: typeof body?.status === "string" ? body.status.slice(0, 40) : null,
        payload,
        note: secretConfigured ? null : "No webhook secret configured: treated as an unauthenticated hint only",
      })
      .onConflictDoNothing()
      .returning({ id: schema.paymentEvents.id });
    if (inserted.length === 0) return NextResponse.json({ ok: true, duplicate: true });
  } else {
    await db.insert(schema.paymentEvents).values({
      paymentId: payment?.id ?? null,
      source: "webhook",
      signatureValid: secretConfigured ? true : null,
      status: typeof body?.status === "string" ? body.status.slice(0, 40) : null,
      payload,
    });
  }

  if (!payment) return NextResponse.json({ ok: true, matched: false });

  // Independent server-side verification with Lipila before any fulfilment.
  const result = await verifyPayment(payment.id, "webhook");
  return NextResponse.json({ ok: true, result: result.status });
}
