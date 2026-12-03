import { requireUser } from "@/server/auth";
import { authorSales } from "@/server/author-stats";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { EmptyState, StatusBadge, Table } from "@/components/ui/misc";
import { Pagination } from "@/components/books/pagination";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";

const PER = 50;

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireUser({ roles: ["author"] });
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const sales = await authorSales(user.id, PER + 1, (page - 1) * PER);
  return (
    <>
      <PageHeader title="Sales history" description="Every confirmed sale, with the platform commission and your share. Only payments verified with Lipila appear here." />
      {sales.length ? (
        <Table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Order</th>
              <th>Book</th>
              <th>Payment ref.</th>
              <th className="text-right">Gross</th>
              <th className="text-right">Commission</th>
              <th className="text-right">Your earnings</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {sales.slice(0, PER).map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap">{formatDateTime(s.createdAt)}</td>
                <td className="font-mono text-xs">{s.orderReference}</td>
                <td>
                  {s.title}
                  {s.format === "physical" && <span className="ml-1 text-xs text-ink-soft">(print ×{s.quantity})</span>}
                </td>
                <td className="font-mono text-xs">{s.paymentReference}</td>
                <td className="text-right">{formatMoney(s.grossMinor, s.currency)}</td>
                <td className="text-right text-ink-soft">
                  {formatMoney(s.platformMinor, s.currency)} <span className="text-xs">({s.commissionBps / 100}%)</span>
                </td>
                <td className="text-right font-medium">{formatMoney(s.authorMinor, s.currency)}</td>
                <td>{s.availableAt > new Date() ? <StatusBadge status="pending" /> : <StatusBadge status="successful" />}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState title="No sales yet." />
      )}
      <Pagination page={page} pages={sales.length > PER ? page + 1 : page} params={{}} basePath="/dashboard/sales" />
    </>
  );
}
