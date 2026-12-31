import "server-only";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { adminSaleMessage } from "@/lib/sale-notification";
import { audit } from "../audit";
import { renderEmail, sendEmail } from "../email";
import { buildOrderReceipt } from "../receipt";
import { downloadLinkUrl, linkNote } from "../download-links";
import { emailNotifications, notify, type NotificationInput } from "../notifications";
import { getSettings } from "../settings";
import { splitRevenue } from "@/lib/money";
import { effectivePrice } from "../cart";
import {
  LipilaError,
  checkCollectionStatus,
  createCardCollection,
  createMobileMoneyCollection,
  detectOperator,
  lipilaAmountToMinor,
  lipilaConfig,
  normalizeStatus,
  normalizeZambianMsisdn,
  type LipilaTransaction,
} from "./lipila";

export class CheckoutError extends Error {}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function shortCode(len: number) {
  const bytes = randomToken(len * 2);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes.charCodeAt(i) % ALPHABET.length];
  return out;
}

export function newOrderReference(now = new Date()) {
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, "");
  return `LV-${ymd}-${shortCode(6)}`;
}

export type CustomerDetails = {
  name: string;
  email: string;
  phone: string;
  country: string;
  shippingAddress?: Record<string, string> | null;
};

/**
 * Create an order from the cart. Prices are re-read from the database; the
 * client never supplies amounts.
 */
export async function createOrderFromCart(opts: {
  cartId: string;
  userId: string | null;
  customer: CustomerDetails;
}) {
  const items = await db
    .select({
      cartItemId: schema.cartItems.id,
      format: schema.cartItems.format,
      quantity: schema.cartItems.quantity,
      book: schema.books,
    })
    .from(schema.cartItems)
    .innerJoin(schema.books, eq(schema.books.id, schema.cartItems.bookId))
    .where(eq(schema.cartItems.cartId, opts.cartId));

  if (items.length === 0) throw new CheckoutError("Your cart is empty.");
  const currencies = new Set(items.map((i) => i.book.currency));
  if (currencies.size > 1) throw new CheckoutError("All items must be in the same currency.");

  for (const i of items) {
    if (i.book.status !== "published") throw new CheckoutError(`"${i.book.title}" is no longer available.`);
    if (i.format === "physical" && (!i.book.physicalAvailable || i.book.stockQuantity < i.quantity)) {
      throw new CheckoutError(`Not enough print copies of "${i.book.title}" in stock.`);
    }
  }

  // Prevent buying a digital title the customer already owns.
  const digitalIds = items.filter((i) => i.format === "digital").map((i) => i.book.id);
  if (digitalIds.length) {
    const owned = await db
      .select({ bookId: schema.readerLibraries.bookId })
      .from(schema.readerLibraries)
      .where(
        and(
          inArray(schema.readerLibraries.bookId, digitalIds),
          sql`lower(${schema.readerLibraries.email}) = lower(${opts.customer.email})`,
        ),
      );
    if (owned.length) {
      const titles = items.filter((i) => owned.some((o) => o.bookId === i.book.id)).map((i) => `"${i.book.title}"`);
      throw new CheckoutError(`You already own ${titles.join(", ")}. Remove it from your cart to continue.`);
    }
  }

  const hasPhysical = items.some((i) => i.format === "physical");
  if (hasPhysical && !opts.customer.shippingAddress?.line1) {
    throw new CheckoutError("A delivery address is required for print books.");
  }

  const lines = items.map((i) => {
    const qty = i.format === "digital" ? 1 : i.quantity;
    const unit = effectivePrice(i.book, i.format);
    return { ...i, qty, unit, total: unit * qty };
  });
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  if (subtotal <= 0) throw new CheckoutError("Order total must be greater than zero.");

  const accessToken = randomToken(24);
  const order = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(schema.orders)
      .values({
        reference: newOrderReference(),
        userId: opts.userId,
        customerName: opts.customer.name,
        customerEmail: opts.customer.email.toLowerCase(),
        customerPhone: opts.customer.phone,
        customerCountry: opts.customer.country,
        shippingAddress: hasPhysical ? (opts.customer.shippingAddress ?? null) : null,
        currency: items[0].book.currency,
        subtotalMinor: subtotal,
        totalMinor: subtotal,
        status: "pending",
        accessTokenHash: sha256(accessToken),
      })
      .returning();
    await tx.insert(schema.orderItems).values(
      lines.map((l) => ({
        orderId: order.id,
        bookId: l.book.id,
        authorId: l.book.authorId,
        titleSnapshot: l.book.title,
        format: l.format,
        unitPriceMinor: l.unit,
        quantity: l.qty,
        lineTotalMinor: l.total,
        fulfillmentStatus: l.format === "physical" ? ("pending" as const) : ("not_required" as const),
      })),
    );
    return order;
  });
  return { order, accessToken };
}

function callbackUrl() {
  return `${env.appUrl}/api/webhooks/lipila`;
}

/** Start a Lipila collection for an order. */
export async function initiatePayment(opts: {
  orderId: string;
  method: "mobile_money" | "card";
  msisdn?: string;
  accessToken: string;
  card?: { city: string; address: string; zip: string };
}) {
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, opts.orderId));
  if (!order) throw new CheckoutError("Order not found.");
  if (order.status === "paid") throw new CheckoutError("This order has already been paid.");
  if (order.status === "cancelled") throw new CheckoutError("This order was cancelled.");

  const settings = await getSettings();
  if (!settings.payment_methods.includes(opts.method)) throw new CheckoutError("That payment method is not available.");

  const cfg = lipilaConfig();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.payments)
    .where(eq(schema.payments.orderId, order.id));
  const providerReference = `${order.reference}-${n + 1}`;

  const [payment] = await db
    .insert(schema.payments)
    .values({
      orderId: order.id,
      environment: cfg.environment,
      method: opts.method,
      providerReference,
      accountNumber: opts.msisdn ?? null,
      operator: opts.msisdn ? detectOperator(opts.msisdn) : null,
      currency: order.currency,
      amountMinor: order.totalMinor,
      status: "initiated",
    })
    .returning();

  await db.update(schema.orders).set({ status: "awaiting_payment", updatedAt: new Date() }).where(eq(schema.orders.id, order.id));

  const narration = `lembavelle. order ${order.reference}`;
  let tx: LipilaTransaction;
  try {
    if (opts.method === "mobile_money") {
      if (!opts.msisdn) throw new CheckoutError("A mobile money number is required.");
      tx = await createMobileMoneyCollection({
        referenceId: providerReference,
        amountMinor: order.totalMinor,
        currency: order.currency,
        accountNumber: opts.msisdn,
        narration,
        referenceData: order.reference,
        email: order.customerEmail,
        callbackUrl: callbackUrl(),
      });
    } else {
      const [first, ...rest] = order.customerName.trim().split(/\s+/);
      const phone = normalizeZambianMsisdn(order.customerPhone) ?? order.customerPhone.replace(/[^\d]/g, "");
      tx = await createCardCollection({
        referenceId: providerReference,
        amountMinor: order.totalMinor,
        currency: order.currency,
        narration,
        accountNumber: phone || order.reference,
        referenceData: order.reference,
        backUrl: `${env.appUrl}/checkout/${order.reference}?t=${encodeURIComponent(opts.accessToken)}`,
        callbackUrl: callbackUrl(),
        customer: {
          firstName: first,
          lastName: rest.join(" ") || first,
          phoneNumber: phone,
          email: order.customerEmail,
          city: opts.card?.city ?? "",
          country: order.customerCountry === "OTHER" ? "ZM" : order.customerCountry,
          address: opts.card?.address ?? "",
          zip: opts.card?.zip ?? "",
        },
      });
    }
  } catch (err) {
    if (err instanceof CheckoutError) throw err;
    const e = err as LipilaError;
    await db
      .update(schema.payments)
      .set({
        status: e.ambiguous ? "unknown" : "failed",
        providerMessage: e.message.slice(0, 500),
        rawInitResponse: (e.body as object) ?? null,
        updatedAt: new Date(),
      })
      .where(eq(schema.payments.id, payment.id));
    await db.insert(schema.paymentEvents).values({
      paymentId: payment.id,
      source: "initiation",
      status: e.ambiguous ? "unknown" : "failed",
      payload: (e.body as object) ?? null,
      note: e.message.slice(0, 500),
    });
    if (e.ambiguous) {
      // Lipila may have received it; the status poller/reconciler will resolve it.
      return { payment: { ...payment, status: "unknown" as const }, redirectUrl: null };
    }
    throw new CheckoutError(
      e.message.includes("not configured")
        ? "Payments are temporarily unavailable. Please try again later."
        : `Payment could not be started: ${e.message}`,
    );
  }

  const status = normalizeStatus(tx.status);
  const redirectUrl = typeof tx.cardRedirectionUrl === "string" && tx.cardRedirectionUrl ? tx.cardRedirectionUrl : null;
  await db
    .update(schema.payments)
    .set({
      // Never mark successful from the initiation response; only verified status checks do that.
      status: status === "failed" ? "failed" : "pending",
      providerStatus: tx.status,
      providerMessage: tx.message ?? null,
      providerTransactionId: tx.externalId ?? tx.identifier ?? null,
      redirectUrl,
      rawInitResponse: tx,
      updatedAt: new Date(),
    })
    .where(eq(schema.payments.id, payment.id));
  await db.insert(schema.paymentEvents).values({ paymentId: payment.id, source: "initiation", status: tx.status, payload: tx });

  if (status === "failed") throw new CheckoutError(tx.message || "The payment was declined. Please try again.");
  return { payment, redirectUrl };
}

/**
 * Independently verify a payment with Lipila's status endpoint and apply the
 * result. Safe to call repeatedly (webhook, polling, cron reconciliation).
 */
export async function verifyPayment(paymentId: string, source: "webhook" | "poll" | "cron" | "admin") {
  const [payment] = await db.select().from(schema.payments).where(eq(schema.payments.id, paymentId));
  if (!payment) return { status: "not_found" as const };
  if (payment.status === "successful") return { status: "successful" as const };

  let tx: LipilaTransaction;
  try {
    tx = await checkCollectionStatus(payment.providerReference);
  } catch (err) {
    await db.update(schema.payments).set({ lastCheckedAt: new Date() }).where(eq(schema.payments.id, payment.id));
    if (err instanceof LipilaError && err.httpStatus === 404 && payment.status === "unknown") {
      // Provider never received the request.
      const ageMin = (Date.now() - payment.createdAt.getTime()) / 60000;
      if (ageMin > 30) await markPaymentFailed(payment.id, "Payment request was not received by provider.");
    }
    return { status: "error" as const, message: (err as Error).message };
  }

  const status = normalizeStatus(tx.status);
  await db.insert(schema.paymentEvents).values({
    paymentId: payment.id,
    source: `status_check:${source}`.slice(0, 32),
    status: tx.status,
    payload: tx,
  });
  await db
    .update(schema.payments)
    .set({
      lastCheckedAt: new Date(),
      providerStatus: tx.status,
      providerMessage: tx.message ?? payment.providerMessage,
      providerTransactionId: tx.externalId ?? tx.identifier ?? payment.providerTransactionId,
      operator: tx.paymentType ?? payment.operator,
      updatedAt: new Date(),
    })
    .where(eq(schema.payments.id, payment.id));

  if (status === "successful") {
    const paidMinor = lipilaAmountToMinor(tx.amount);
    const currencyOk = !tx.currency || tx.currency.toUpperCase() === payment.currency;
    const refOk = tx.referenceId === payment.providerReference;
    if (paidMinor !== payment.amountMinor || !currencyOk || !refOk) {
      const MISMATCH = "Amount/currency mismatch — manual review required.";
      if (payment.providerMessage !== MISMATCH) {
        const admins = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(and(inArray(schema.users.role, ["admin", "super_admin"]), eq(schema.users.status, "active")));
        await notify(
          admins.map((a) => ({
            userId: a.id,
            type: "admin.payment_mismatch",
            title: "Payment needs manual review",
            body: `Lipila reported ${payment.providerReference} as successful, but the amount, currency or reference does not match. The order was NOT fulfilled.`,
            href: `/admin/payments?q=${payment.providerReference}`,
          })),
        );
      }
      await audit({
        action: "payment.mismatch",
        entityType: "payment",
        entityId: payment.id,
        details: { expected: payment.amountMinor, paid: paidMinor, currency: tx.currency, referenceId: tx.referenceId },
      });
      await db
        .update(schema.payments)
        .set({ status: "unknown", providerMessage: MISMATCH })
        .where(eq(schema.payments.id, payment.id));
      return { status: "mismatch" as const };
    }
    await fulfilPayment(payment.id);
    return { status: "successful" as const };
  }
  if (status === "failed") {
    await markPaymentFailed(payment.id, tx.message ?? "Payment failed.");
    return { status: "failed" as const };
  }
  if (payment.status === "unknown" || payment.status === "initiated") {
    await db.update(schema.payments).set({ status: "pending" }).where(eq(schema.payments.id, payment.id));
  }
  return { status: "pending" as const };
}

async function markPaymentFailed(paymentId: string, message: string) {
  await db.transaction(async (tx) => {
    const [p] = await tx
      .update(schema.payments)
      .set({ status: "failed", providerMessage: message.slice(0, 500), updatedAt: new Date() })
      .where(and(eq(schema.payments.id, paymentId), ne(schema.payments.status, "successful")))
      .returning();
    if (!p) return;
    // Only fail the order if no other attempt is still live or successful.
    const [live] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.orderId, p.orderId),
          inArray(schema.payments.status, ["initiated", "pending", "unknown", "successful"]),
        ),
      );
    if (live.n === 0) {
      await tx
        .update(schema.orders)
        .set({ status: "failed", updatedAt: new Date() })
        .where(and(eq(schema.orders.id, p.orderId), ne(schema.orders.status, "paid")));
    }
  });
}

/**
 * Idempotent fulfilment: mark paid, grant library access, record the earnings
 * ledger and commissions. Protected by row locks + unique constraints so
 * duplicate webhooks/polls can never double-grant or double-credit.
 */
export async function fulfilPayment(paymentId: string) {
  const settings = await getSettings();
  const pendingNotifications: NotificationInput[] = [];
  type Receipt = { orderId: string; email: string; name: string; reference: string; total: string; titles: string[]; digitalBookIds: string[] };
  const receiptBox: { value: Receipt | null } = { value: null };

  await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.id, paymentId))
      .for("update");
    if (!payment || payment.status === "successful") return;

    await tx
      .update(schema.payments)
      .set({ status: "successful", confirmedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.payments.id, payment.id));

    const [order] = await tx
      .update(schema.orders)
      .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.orders.id, payment.orderId), ne(schema.orders.status, "paid")))
      .returning();

    if (!order) {
      // Order already paid by another attempt: this is a duplicate payment.
      await tx.insert(schema.auditLogs).values({
        action: "payment.duplicate",
        entityType: "payment",
        entityId: payment.id,
        details: { orderId: payment.orderId, amountMinor: payment.amountMinor, note: "Refund required" },
      });
      const admins = await tx
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(inArray(schema.users.role, ["admin", "super_admin"]));
      for (const a of admins) {
        pendingNotifications.push({
          userId: a.id,
          type: "admin.duplicate_payment",
          title: "Duplicate payment needs a refund",
          body: `Payment ${payment.providerReference} was received for an order that was already paid.`,
          href: `/admin/payments?q=${payment.providerReference}`,
        });
      }
      await notify(pendingNotifications, tx);
      return;
    }

    const items = await tx.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
    const holdMs = settings.earnings_hold_days * 86400_000;
    const commissionBps = settings.commission_bps;

    // If the buyer has a verified account with this email, link the entitlement.
    let libraryUserId = order.userId;
    if (!libraryUserId) {
      const [u] = await tx
        .select({ id: schema.users.id, verified: schema.users.emailVerifiedAt })
        .from(schema.users)
        .where(sql`lower(${schema.users.email}) = lower(${order.customerEmail})`);
      if (u?.verified) libraryUserId = u.id;
    }

    let platformMinor = 0;
    let authorMinor = 0;
    for (const item of items) {
      if (item.format === "digital") {
        await tx
          .insert(schema.readerLibraries)
          .values({ userId: libraryUserId, email: order.customerEmail, bookId: item.bookId, orderId: order.id })
          .onConflictDoNothing();
      } else {
        await tx
          .update(schema.books)
          .set({ stockQuantity: sql`GREATEST(${schema.books.stockQuantity} - ${item.quantity}, 0)` })
          .where(eq(schema.books.id, item.bookId));
      }

      const split = splitRevenue(item.lineTotalMinor, commissionBps);
      platformMinor += split.platformMinor;
      authorMinor += split.authorMinor;
      const [earning] = await tx
        .insert(schema.authorEarnings)
        .values({
          authorId: item.authorId,
          orderId: order.id,
          orderItemId: item.id,
          bookId: item.bookId,
          paymentId: payment.id,
          orderReference: order.reference,
          paymentReference: payment.providerTransactionId ?? payment.providerReference,
          currency: order.currency,
          grossMinor: item.lineTotalMinor,
          commissionBps,
          platformCommissionMinor: split.platformMinor,
          authorEarningMinor: split.authorMinor,
          paymentStatus: "confirmed",
          availableAt: new Date(Date.now() + holdMs),
        })
        .onConflictDoNothing()
        .returning();
      if (earning) {
        await tx.insert(schema.platformCommissions).values({
          orderId: order.id,
          orderItemId: item.id,
          earningId: earning.id,
          currency: order.currency,
          amountMinor: split.platformMinor,
          commissionBps,
        });
        await tx
          .update(schema.books)
          .set({ salesCount: sql`${schema.books.salesCount} + ${item.quantity}` })
          .where(eq(schema.books.id, item.bookId));
        pendingNotifications.push({
          userId: item.authorId,
          type: "author.sale",
          title: `You sold a copy of "${item.titleSnapshot}"`,
          body: `Order ${order.reference}: ${formatMoney(split.authorMinor, order.currency)} has been added to your earnings ledger (available after ${settings.earnings_hold_days} days).`,
          href: "/dashboard/earnings",
        });
      }
    }

    if (libraryUserId) {
      pendingNotifications.push({
        userId: libraryUserId,
        type: "reader.purchase_confirmed",
        title: "Your purchase is confirmed",
        body: `Order ${order.reference} is paid. Your books are waiting in your library.`,
        href: "/library",
      });
    }

    // Tell the platform's admins about every sale.
    const admins = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(inArray(schema.users.role, ["admin", "super_admin"]), eq(schema.users.status, "active")));
    const sale = adminSaleMessage({
      reference: order.reference,
      currency: order.currency,
      totalMinor: order.totalMinor,
      platformMinor,
      authorMinor,
      customerName: order.customerName,
      items: items.map((i) => ({ title: i.titleSnapshot, format: i.format, quantity: i.quantity })),
    });
    for (const a of admins) pendingNotifications.push({ userId: a.id, ...sale });

    await notify(pendingNotifications, tx);
    await tx.insert(schema.auditLogs).values({
      action: "order.paid",
      entityType: "order",
      entityId: order.id,
      details: { reference: order.reference, paymentId: payment.id, totalMinor: order.totalMinor },
    });
    receiptBox.value = {
      orderId: order.id,
      email: order.customerEmail,
      name: order.customerName,
      reference: order.reference,
      total: formatMoney(order.totalMinor, order.currency),
      titles: items.map((i) => i.titleSnapshot),
      digitalBookIds: items.filter((i) => i.format === "digital").map((i) => i.bookId),
    };
  });

  // Side effects after commit.
  await emailNotifications(pendingNotifications.filter((n) => n.type !== "reader.purchase_confirmed"));
  const r = receiptBox.value;
  if (r) {
    // Personal download links for every digital title the author allows downloads for.
    const downloads = r.digitalBookIds.length
      ? await db
          .select({ entryId: schema.readerLibraries.id, title: schema.books.title })
          .from(schema.readerLibraries)
          .innerJoin(schema.books, eq(schema.books.id, schema.readerLibraries.bookId))
          .where(
            and(
              sql`lower(${schema.readerLibraries.email}) = lower(${r.email})`,
              inArray(schema.readerLibraries.bookId, r.digitalBookIds),
              isNull(schema.readerLibraries.revokedAt),
              eq(schema.books.allowDownload, true),
            ),
          )
      : [];
    if (downloads.length) {
      await db
        .update(schema.readerLibraries)
        .set({ linkSentAt: new Date() })
        .where(inArray(schema.readerLibraries.id, downloads.map((d) => d.entryId)));
    }
    // The PDF receipt is a nice-to-have: never let it block the confirmation.
    const receipt = await buildOrderReceipt(r.orderId).catch((err) => {
      console.error("[receipt] could not build PDF", err);
      return null;
    });
    await sendEmail({
      to: r.email,
      subject: `Your Lembavelle receipt — ${r.reference}`,
      attachments: receipt ? [{ filename: receipt.filename, content: receipt.pdf, contentType: "application/pdf" }] : undefined,
      html: renderEmail({
        heading: `Thank you, ${r.name.split(" ")[0]}.`,
        paragraphs: [
          `Your payment of ${r.total} for order ${r.reference} has been confirmed.`,
          `Titles: ${r.titles.join(", ")}.`,
          ...(receipt ? ["Your receipt is attached as a PDF."] : []),
          downloads.length
            ? "Your books are ready. Tap below to download, or sign in with this email address to read online."
            : "Sign in (or create an account) with this email address to read your books online.",
        ],
        links: downloads.map((d) => ({ label: `Download "${d.title}"`, href: downloadLinkUrl(d.entryId) })),
        note: downloads.length ? linkNote() : undefined,
        cta: { label: "Open my library", href: `${env.appUrl}/library` },
      }),
    });
  }
}

/** Reconcile stale pending payments (called by cron). */
export async function reconcilePendingPayments(limit = 25) {
  const rows = await db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(
      and(
        inArray(schema.payments.status, ["initiated", "pending", "unknown"]),
        sql`${schema.payments.createdAt} > now() - interval '3 days'`,
        sql`(${schema.payments.lastCheckedAt} IS NULL OR ${schema.payments.lastCheckedAt} < now() - interval '2 minutes')`,
      ),
    )
    .orderBy(schema.payments.createdAt)
    .limit(limit);
  const results = [];
  for (const r of rows) results.push({ id: r.id, ...(await verifyPayment(r.id, "cron")) });
  // Expire very old unresolved payments.
  await db.execute(sql`
    UPDATE payments SET status = 'cancelled', provider_message = 'Expired without confirmation', updated_at = now()
    WHERE status IN ('initiated','pending') AND created_at < now() - interval '3 days'`);
  return results;
}
