import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";

export type Balances = {
  totalEarnedMinor: number;
  pendingMinor: number;
  availableMinor: number;
  withdrawnMinor: number;
  inFlightMinor: number;
};

/**
 * Author balances derived from the immutable ledger:
 *   available = matured earnings − (paid + approved + requested withdrawals)
 *   pending   = earnings still inside the holding period
 */
export async function getAuthorBalances(authorId: string, tx?: Tx): Promise<Balances> {
  const conn = tx ?? db;
  const [e] = await conn
    .select({
      total: sql<string>`coalesce(sum(${schema.authorEarnings.authorEarningMinor}),0)`,
      matured: sql<string>`coalesce(sum(${schema.authorEarnings.authorEarningMinor}) filter (where ${schema.authorEarnings.availableAt} <= now()),0)`,
    })
    .from(schema.authorEarnings)
    .where(and(eq(schema.authorEarnings.authorId, authorId), eq(schema.authorEarnings.paymentStatus, "confirmed")));
  const [w] = await conn
    .select({
      paid: sql<string>`coalesce(sum(${schema.withdrawalRequests.amountMinor}) filter (where ${schema.withdrawalRequests.status} = 'paid'),0)`,
      inFlight: sql<string>`coalesce(sum(${schema.withdrawalRequests.amountMinor}) filter (where ${schema.withdrawalRequests.status} in ('requested','approved')),0)`,
    })
    .from(schema.withdrawalRequests)
    .where(eq(schema.withdrawalRequests.authorId, authorId));
  const total = Number(e.total);
  const matured = Number(e.matured);
  const paid = Number(w.paid);
  const inFlight = Number(w.inFlight);
  return {
    totalEarnedMinor: total,
    pendingMinor: total - matured,
    availableMinor: Math.max(0, matured - paid - inFlight),
    withdrawnMinor: paid,
    inFlightMinor: inFlight,
  };
}

export class WithdrawalError extends Error {}

export async function requestWithdrawal(opts: {
  authorId: string;
  amountMinor: number;
  minMinor: number;
  payoutMethod: string;
  payoutDetails: Record<string, string>;
}) {
  return db.transaction(async (tx) => {
    // Serialise withdrawal requests per author to prevent double-spending.
    await tx.execute(sql`SELECT user_id FROM author_profiles WHERE user_id = ${opts.authorId} FOR UPDATE`);
    const balances = await getAuthorBalances(opts.authorId, tx);
    if (opts.amountMinor < opts.minMinor) throw new WithdrawalError("Amount is below the minimum withdrawal.");
    if (opts.amountMinor > balances.availableMinor) throw new WithdrawalError("Amount exceeds your available balance.");
    const [row] = await tx
      .insert(schema.withdrawalRequests)
      .values({
        authorId: opts.authorId,
        currency: "ZMW",
        amountMinor: opts.amountMinor,
        payoutMethod: opts.payoutMethod,
        payoutDetails: opts.payoutDetails,
      })
      .returning();
    return row;
  });
}

/** Everything earned that hasn't been paid out or requested yet, including earnings still on hold. */
export function owedMinor(b: Balances) {
  return Math.max(0, b.totalEarnedMinor - b.withdrawnMinor - b.inFlightMinor);
}

/**
 * Record a payout an administrator already made outside the system (e.g. a
 * mobile-money transfer), so the author's balance reflects it. Stored as a
 * withdrawal that is already "paid". It can cover earnings still in the
 * holding period (the admin chose to pay early), but never more than the
 * author has earned and not yet been paid.
 */
export async function recordManualPayout(opts: {
  authorId: string;
  amountMinor: number;
  payoutMethod: "mobile_money" | "bank" | "other";
  network?: string;
  reference: string;
  paidAt: Date;
  note?: string;
  adminId: string;
}) {
  return db.transaction(async (tx) => {
    // Same per-author lock as requestWithdrawal, so the two can't race.
    await tx.execute(sql`SELECT id FROM users WHERE id = ${opts.authorId} FOR UPDATE`);
    await tx.execute(sql`SELECT user_id FROM author_profiles WHERE user_id = ${opts.authorId} FOR UPDATE`);
    const balances = await getAuthorBalances(opts.authorId, tx);
    const owed = owedMinor(balances);
    if (opts.amountMinor <= 0) throw new WithdrawalError("Enter an amount greater than zero.");
    if (opts.amountMinor > owed) {
      throw new WithdrawalError(`That's more than this author is owed. The most you can record is K${(owed / 100).toFixed(2)}.`);
    }
    const details: Record<string, string> = { recordedBy: "admin" };
    if (opts.network) details.network = opts.network;
    if (opts.note) details.note = opts.note;
    const [row] = await tx
      .insert(schema.withdrawalRequests)
      .values({
        authorId: opts.authorId,
        currency: "ZMW",
        amountMinor: opts.amountMinor,
        payoutMethod: opts.payoutMethod,
        payoutDetails: details,
        status: "paid",
        adminNote: opts.note || "Payout made directly by Lembavelle (no request).",
        payoutReference: opts.reference,
        processedBy: opts.adminId,
        processedAt: opts.paidAt,
        createdAt: opts.paidAt,
      })
      .returning();
    return row;
  });
}

export async function platformTotals() {
  const [r] = await db
    .select({
      gross: sql<string>`coalesce(sum(${schema.authorEarnings.grossMinor}),0)`,
      platform: sql<string>`coalesce(sum(${schema.authorEarnings.platformCommissionMinor}),0)`,
      authors: sql<string>`coalesce(sum(${schema.authorEarnings.authorEarningMinor}),0)`,
    })
    .from(schema.authorEarnings);
  const [w] = await db
    .select({
      paid: sql<string>`coalesce(sum(${schema.withdrawalRequests.amountMinor}) filter (where ${schema.withdrawalRequests.status}='paid'),0)`,
      pendingCount: sql<number>`count(*) filter (where ${schema.withdrawalRequests.status} in ('requested','approved'))::int`,
    })
    .from(schema.withdrawalRequests);
  return {
    grossMinor: Number(r.gross),
    platformMinor: Number(r.platform),
    authorsMinor: Number(r.authors),
    paidOutMinor: Number(w.paid),
    pendingWithdrawals: w.pendingCount,
  };
}

