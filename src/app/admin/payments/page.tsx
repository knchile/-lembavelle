import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { verifyPaymentNowAction } from "@/actions/admin";
import { isLipilaConfigured, lipilaConfig } from "@/server/payments/lipila";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, pageParam, SearchBox, str } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/books/pagination";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

const STATUSES = ["initiated", "pending", "successful", "failed", "cancelled", "unknown"] as const;
const PER_PAGE = 40;

export default async function AdminPayments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = str(sp.status);
  const q = str(sp.q).trim();
  const page = pageParam(sp.page);
  const p = schema.payments;
  const conds: SQL[] = [];
  if ((STATUSES as readonly string[]).includes(status)) conds.push(eq(p.status, status as (typeof STATUSES)[number]));
  if (q) conds.push(or(ilike(p.providerReference, `%${q}%`), ilike(p.providerTransactionId, `%${q}%`), ilike(p.accountNumber, `%${q}%`))!);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ n }], duplicates] = await Promise.all([
    db
      .select({ payment: p, reference: schema.orders.reference, orderStatus: schema.orders.status })
      .from(p)
      .innerJoin(schema.orders, eq(schema.orders.id, p.orderId))
      .where(where)
      .orderBy(desc(p.createdAt))
      .limit(PER_PAGE)
      .offset((page - 1) * PER_PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(p).where(where),
    db.select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "payment.duplicate")).orderBy(desc(schema.auditLogs.createdAt)).limit(10),
  ]);
  const cfg = lipilaConfig();
  return (
    <>
      <PageHeader title="Payments" description={`Lipila ${cfg.environment} · ${isLipilaConfigured() ? "configured" : "NOT configured"}. Every status shown here was confirmed server-side with Lipila.`} />
      {duplicates.length > 0 && (
        <Alert tone="warning" className="mb-6">
          {duplicates.length} duplicate payment(s) recorded — the customer paid more than once for the same order. Lipila does not support automated refunds; refund these manually and note the reference in the audit trail.
          <ul className="mt-2 list-disc pl-5 text-xs">
            {duplicates.map((d) => <li key={d.id}>Payment {d.entityId} · {formatDateTime(d.createdAt)}</li>)}
          </ul>
        </Alert>
      )}
      <FilterTabs basePath="/admin/payments" param="status" current={status} keep={{ q }} options={[{ value: "", label: "All" }, ...STATUSES.map((s) => ({ value: s, label: s }))]} />
      <SearchBox basePath="/admin/payments" q={q} placeholder="Lipila reference, transaction ID or phone" hidden={{ status }} />
      <Table>
        <thead><tr><th>Reference</th><th>Order</th><th>Method</th><th>Amount</th><th>Status</th><th>Created</th><th /></tr></thead>
        <tbody>
          {rows.map(({ payment: r, reference }) => (
            <tr key={r.id}>
              <td className="font-mono text-xs">{r.providerReference}<div className="text-ink-soft">{r.environment}</div></td>
              <td><Link href={`/admin/orders/${reference}`} className="font-mono text-xs text-forest hover:underline">{reference}</Link></td>
              <td>{r.method === "mobile_money" ? `MoMo ${r.operator ?? ""}` : "Card"}</td>
              <td>{formatMoney(r.amountMinor, r.currency)}</td>
              <td><StatusBadge status={r.status} /></td>
              <td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
              <td>
                {["initiated", "pending", "unknown"].includes(r.status) && (
                  <form action={verifyPaymentNowAction}>
                    <input type="hidden" name="paymentId" value={r.id} />
                    <SubmitButton size="sm" variant="secondary" pendingLabel="Checking…">Re-check</SubmitButton>
                  </form>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-ink-soft">No payments match.</td></tr>}
        </tbody>
      </Table>
      <Pagination page={page} pages={Math.ceil(n / PER_PAGE)} params={{ status, q }} basePath="/admin/payments" />
    </>
  );
}
