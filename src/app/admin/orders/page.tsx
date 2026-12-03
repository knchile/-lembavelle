import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, pageParam, SearchBox, str } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/books/pagination";
import { StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

const STATUSES = ["pending", "awaiting_payment", "paid", "failed", "cancelled", "refunded"] as const;
const PER_PAGE = 40;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = str(sp.status);
  const q = str(sp.q).trim();
  const page = pageParam(sp.page);
  const o = schema.orders;
  const conds: SQL[] = [];
  if ((STATUSES as readonly string[]).includes(status)) conds.push(eq(o.status, status as (typeof STATUSES)[number]));
  if (status === "physical") conds.push(sql`EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = orders.id AND oi.fulfillment_status IN ('pending','shipped'))`);
  if (q) conds.push(or(ilike(o.reference, `%${q}%`), ilike(o.customerEmail, `%${q}%`), ilike(o.customerName, `%${q}%`), ilike(o.customerPhone, `%${q}%`))!);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ n }]] = await Promise.all([
    db.select().from(o).where(where).orderBy(desc(o.createdAt)).limit(PER_PAGE).offset((page - 1) * PER_PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(o).where(where),
  ]);
  return (
    <>
      <PageHeader title="Orders" description="Every checkout, including unpaid and failed attempts." actions={<a className="text-sm text-forest underline" href={`/api/admin/export?type=orders${status ? `&status=${status}` : ""}`}>Export CSV</a>} />
      <FilterTabs basePath="/admin/orders" param="status" current={status} keep={{ q }} options={[{ value: "", label: "All" }, ...STATUSES.map((s) => ({ value: s, label: s.replace("_", " ") })), { value: "physical", label: "To ship" }]} />
      <SearchBox basePath="/admin/orders" q={q} placeholder="Reference, email, name or phone" hidden={{ status }} />
      <Table>
        <thead><tr><th>Reference</th><th>Customer</th><th>Total</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/admin/orders/${r.reference}`} className="font-mono text-xs text-forest hover:underline">{r.reference}</Link></td>
              <td>{r.customerName}<div className="text-xs text-ink-soft">{r.customerEmail}{r.userId ? "" : " · guest"}</div></td>
              <td>{formatMoney(r.totalMinor, r.currency)}</td>
              <td><StatusBadge status={r.status} /></td>
              <td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ink-soft">No orders match.</td></tr>}
        </tbody>
      </Table>
      <Pagination page={page} pages={Math.ceil(n / PER_PAGE)} params={{ status, q }} basePath="/admin/orders" />
    </>
  );
}
