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

