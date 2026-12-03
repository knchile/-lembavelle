import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { processWithdrawalAction } from "@/actions/admin";
import { getAuthorBalances } from "@/server/earnings";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, str } from "@/components/admin/filter-bar";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Alert, Card, EmptyState, StatusBadge } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

const OPEN = ["requested", "approved"] as const;

export default async function AdminWithdrawals({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const status = str((await searchParams).status) || "open";
  const w = schema.withdrawalRequests;
  const where =
    status === "open" ? inArray(w.status, [...OPEN]) : (["rejected", "paid", "requested", "approved"] as const).includes(status as never) ? eq(w.status, status as "paid") : undefined;
  const rows = await db
    .select({ w, name: schema.users.fullName, email: schema.users.email })
    .from(w)
    .innerJoin(schema.users, eq(schema.users.id, w.authorId))
    .where(where)
    .orderBy(desc(w.createdAt))
    .limit(100);
  const balances = new Map(
    await Promise.all([...new Set(rows.filter((r) => OPEN.includes(r.w.status as never)).map((r) => r.w.authorId))].map(async (id) => [id, await getAuthorBalances(id)] as const)),
  );

  return (
    <>
      <PageHeader title="Withdrawals" description="Author payouts are made manually (Lipila does not pay authors automatically). Approve, pay via the author's chosen method, then record the transaction reference." />
      <FilterTabs basePath="/admin/withdrawals" param="status" current={status} options={[{ value: "open", label: "Open" }, { value: "requested", label: "Requested" }, { value: "approved", label: "Approved" }, { value: "paid", label: "Paid" }, { value: "rejected", label: "Rejected" }, { value: "all", label: "All" }]} />
      <Alert tone="info" className="mb-6">Requested and approved amounts are already reserved from the author&apos;s available balance. Rejecting returns the amount to their balance.</Alert>
      {rows.length === 0 ? (
        <EmptyState title="No withdrawals here." />
      ) : (
        <div className="space-y-4">
          {rows.map(({ w: r, name, email }) => {
            const bal = balances.get(r.authorId);
            return (
              <Card key={r.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-display text-2xl text-forest">{formatMoney(r.amountMinor, r.currency)}</p>
                    <p className="text-sm"><Link className="text-forest underline" href={`/admin/users/${r.authorId}`}>{name}</Link> · {email}</p>
                    <p className="mt-1 text-xs text-ink-soft">Requested {formatDateTime(r.createdAt)}{r.processedAt && ` · processed ${formatDateTime(r.processedAt)}`}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <div><dt className="eyebrow text-[10px]">Method</dt><dd className="capitalize">{r.payoutMethod.replace("_", " ")}</dd></div>
                  {Object.entries(r.payoutDetails).map(([k, v]) => (
                    <div key={k}><dt className="eyebrow text-[10px]">{k.replace(/([A-Z])/g, " $1")}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
                {bal && <p className="mt-3 text-xs text-ink-soft">Author ledger: {formatMoney(bal.totalEarnedMinor)} earned · {formatMoney(bal.withdrawnMinor)} paid · {formatMoney(bal.inFlightMinor)} in progress · {formatMoney(bal.availableMinor)} still available.</p>}
                {r.adminNote && <p className="mt-2 text-sm">Note: {r.adminNote}</p>}
                {r.payoutReference && <p className="mt-1 text-sm">Payout reference: <span className="font-mono">{r.payoutReference}</span></p>}
                {OPEN.includes(r.status as never) && (
                  <ActionForm action={processWithdrawalAction} className="mt-5 grid gap-3 border-t hairline pt-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <input type="hidden" name="withdrawalId" value={r.id} />
                    <label className="text-xs">Note / reason<Input name="note" className="mt-1 h-10" /></label>
                    <label className="text-xs">Payout transaction reference<Input name="reference" className="mt-1 h-10" disabled={r.status !== "approved"} /></label>
                    <div className="flex flex-wrap gap-2">
                      {r.status === "requested" && <SubmitButton name="decision" value="approve" size="sm">Approve</SubmitButton>}
                      {r.status === "approved" && <SubmitButton name="decision" value="paid" size="sm" confirm="Confirm you have sent this payment?">Mark paid</SubmitButton>}
                      <SubmitButton name="decision" value="reject" size="sm" variant="danger" confirm="Reject this withdrawal? The amount returns to the author's balance.">Reject</SubmitButton>
                    </div>
                  </ActionForm>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
