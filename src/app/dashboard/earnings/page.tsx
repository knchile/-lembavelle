import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { getAuthorBalances } from "@/server/earnings";
import { getSettings } from "@/server/settings";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { Alert, EmptyState, StatCard, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { PayoutForm, WithdrawForm } from "./forms";

export default async function EarningsPage() {
  const user = await requireUser({ roles: ["author"] });
  const [balances, settings, [profile], withdrawals] = await Promise.all([
    getAuthorBalances(user.id),
    getSettings(),
    db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, user.id)),
    db.select().from(schema.withdrawalRequests).where(eq(schema.withdrawalRequests.authorId, user.id)).orderBy(desc(schema.withdrawalRequests.createdAt)),
  ]);
  const canWithdraw = Boolean(profile?.payoutMethod) && balances.availableMinor >= settings.min_withdrawal_minor && Boolean(user.emailVerifiedAt);

  return (
    <>
      <PageHeader
        title="Earnings & withdrawals"
        description={`You receive ${(10000 - settings.commission_bps) / 100}% of each confirmed sale (rate at the time of sale). Earnings become available ${settings.earnings_hold_days} days after the sale.`}
      />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Available balance" value={formatMoney(balances.availableMinor)} />
        <StatCard label="Pending clearance" value={formatMoney(balances.pendingMinor)} />
        <StatCard label="In processing" value={formatMoney(balances.inFlightMinor)} hint="requested or approved withdrawals" />
        <StatCard label="Paid out" value={formatMoney(balances.withdrawnMinor)} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section className="border hairline bg-white p-6">
          <h2 className="mb-1 text-2xl text-forest">Request a withdrawal</h2>
          <p className="mb-5 text-sm text-ink-soft">Withdrawals are reviewed and paid manually by our finance team, usually within 3 working days.</p>
          {!profile?.payoutMethod && <Alert tone="warning" className="mb-4">Add your payout details first.</Alert>}
          <WithdrawForm max={formatMoney(balances.availableMinor)} min={formatMoney(settings.min_withdrawal_minor)} disabled={!canWithdraw} />
        </section>
        <section className="border hairline bg-white p-6">
          <h2 className="mb-5 text-2xl text-forest">Payout details</h2>
          <PayoutForm method={profile?.payoutMethod ?? null} details={profile?.payoutDetails ?? null} />
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl text-forest">Withdrawal history</h2>
        {withdrawals.length ? (
          <Table>
            <thead>
              <tr>
                <th>Requested</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Reference / note</th>
              </tr>
            </thead>
            <tbody>
              {withdrawals.map((w) => (
                <tr key={w.id}>
                  <td>{formatDate(w.createdAt)}</td>
                  <td className="font-medium">{formatMoney(w.amountMinor, w.currency)}</td>
                  <td>
                    {w.payoutMethod === "bank"
                      ? "Bank"
                      : w.payoutMethod === "other"
                        ? "Cash or other"
                        : `Mobile money${w.payoutDetails.network ? ` (${w.payoutDetails.network})` : ""}`}
                  </td>
                  <td>
                    <StatusBadge status={w.status} />
                  </td>
                  <td className="text-xs text-ink-soft">{[w.payoutReference, w.adminNote].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No withdrawals yet." />
        )}
      </section>
    </>
  );
}
