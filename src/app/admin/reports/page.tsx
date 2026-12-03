import { sql } from "drizzle-orm";
import { db } from "@/db";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "../guard";

type Month = { month: string; orders: number; copies: number; gross: string; platform: string; authors: string };
type Top = { title: string; author_name: string; copies: number; gross: string };
type TopAuthor = { name: string; copies: number; earned: string };

export default async function AdminReports() {
  await requireAdmin();
  const [months, topBooks, topAuthors] = await Promise.all([
    db.execute(sql`
      SELECT to_char(date_trunc('month', e.created_at), 'YYYY-MM') AS month,
             count(DISTINCT e.order_id)::int AS orders,
             coalesce(sum(oi.quantity),0)::int AS copies,
             sum(e.gross_minor)::bigint AS gross,
             sum(e.platform_commission_minor)::bigint AS platform,
             sum(e.author_earning_minor)::bigint AS authors
      FROM author_earnings e JOIN order_items oi ON oi.id = e.order_item_id
      WHERE e.created_at > date_trunc('month', now()) - interval '11 months'
      GROUP BY 1 ORDER BY 1 DESC`) as unknown as Promise<Month[]>,
    db.execute(sql`
      SELECT b.title, b.author_name, sum(oi.quantity)::int AS copies, sum(e.gross_minor)::bigint AS gross
      FROM author_earnings e JOIN order_items oi ON oi.id = e.order_item_id JOIN books b ON b.id = e.book_id
      WHERE e.created_at > now() - interval '90 days'
      GROUP BY b.id ORDER BY copies DESC LIMIT 10`) as unknown as Promise<Top[]>,
    db.execute(sql`
      SELECT coalesce(ap.display_name, u.full_name) AS name, sum(oi.quantity)::int AS copies, sum(e.author_earning_minor)::bigint AS earned
      FROM author_earnings e JOIN order_items oi ON oi.id = e.order_item_id JOIN users u ON u.id = e.author_id
      LEFT JOIN author_profiles ap ON ap.user_id = e.author_id
      WHERE e.created_at > now() - interval '90 days'
      GROUP BY 1 ORDER BY earned DESC LIMIT 10`) as unknown as Promise<TopAuthor[]>,
  ]);
  return (
    <>
      <PageHeader
        title="Reports"
        description="Confirmed sales only (from the earnings ledger). Amounts in ZMW."
        actions={
          <>
            <a className="text-sm text-forest underline" href="/api/admin/export?type=sales">Sales ledger CSV</a>
            <a className="text-sm text-forest underline" href="/api/admin/export?type=withdrawals">Withdrawals CSV</a>
          </>
        }
      />
      <h2 className="mb-4 text-2xl text-forest">Monthly summary (12 months)</h2>
      <Table>
        <thead><tr><th>Month</th><th>Orders</th><th>Copies</th><th>Gross sales</th><th>Platform commission</th><th>Author earnings</th></tr></thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <td>{m.month}</td><td>{m.orders}</td><td>{m.copies}</td>
              <td>{formatMoney(Number(m.gross))}</td><td>{formatMoney(Number(m.platform))}</td><td>{formatMoney(Number(m.authors))}</td>
            </tr>
          ))}
          {months.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-ink-soft">No sales yet.</td></tr>}
        </tbody>
      </Table>
      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <section>
          <h2 className="mb-4 text-2xl text-forest">Top books (90 days)</h2>
          <Table>
            <thead><tr><th>Book</th><th>Copies</th><th>Gross</th></tr></thead>
            <tbody>
              {topBooks.map((b, i) => <tr key={i}><td>{b.title}<div className="text-xs text-ink-soft">{b.author_name}</div></td><td>{b.copies}</td><td>{formatMoney(Number(b.gross))}</td></tr>)}
              {topBooks.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-ink-soft">No sales yet.</td></tr>}
            </tbody>
          </Table>
        </section>
        <section>
          <h2 className="mb-4 text-2xl text-forest">Top authors (90 days)</h2>
          <Table>
            <thead><tr><th>Author</th><th>Copies</th><th>Earned</th></tr></thead>
            <tbody>
              {topAuthors.map((a, i) => <tr key={i}><td>{a.name}</td><td>{a.copies}</td><td>{formatMoney(Number(a.earned))}</td></tr>)}
              {topAuthors.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-ink-soft">No sales yet.</td></tr>}
            </tbody>
          </Table>
        </section>
      </div>
    </>
  );
}
