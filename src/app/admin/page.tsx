import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAdminRole } from "@/server/auth";
import { platformTotals } from "@/server/earnings";
import { isLipilaConfigured, lipilaConfig } from "@/server/payments/lipila";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { Alert, StatCard, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { signupSourceLabel } from "@/lib/signup-sources";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "./guard";

export default async function AdminOverview() {
  const user = await requireStaff();
  const admin = isAdminRole(user.role);
  const [counts] = (await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM users WHERE role = 'author') AS authors,
      (SELECT count(*)::int FROM users WHERE role = 'reader') AS readers,
      (SELECT count(*)::int FROM books WHERE status = 'published') AS published,
      (SELECT count(*)::int FROM books WHERE status IN ('submitted','under_review')) AS pending,
      (SELECT count(*)::int FROM books WHERE pending_changes IS NOT NULL) AS changes,
      (SELECT count(*)::int FROM books WHERE status = 'published' AND category_id IS NULL) AS live_uncategorised,
      (SELECT count(*)::int FROM orders WHERE status = 'paid') AS orders,
      (SELECT count(*)::int FROM orders WHERE status = 'paid' AND paid_at > now() - interval '30 days') AS orders30,
      (SELECT coalesce(sum(gross_minor),0)::bigint FROM author_earnings WHERE created_at > now() - interval '30 days') AS gross30
  `)) as unknown as Record<string, number | string>[];
  const totals = admin ? await platformTotals() : null;
  const queue = await db
    .select({ id: schema.books.id, title: schema.books.title, authorName: schema.books.authorName, status: schema.books.status, submittedAt: schema.books.submittedAt })
    .from(schema.books)
    .where(inArray(schema.books.status, ["submitted", "under_review"]))
    .orderBy(schema.books.submittedAt)
    .limit(8);
  const recentOrders = admin
    ? await db.select().from(schema.orders).where(eq(schema.orders.status, "paid")).orderBy(desc(schema.orders.paidAt)).limit(8)
    : [];
  const lipila = lipilaConfig();
  // Where authors who joined in the last 30 days say they heard about us,
  // next to how many arrived through a tagged ad link.
  const sources = admin
    ? ((await db.execute(sql`
        SELECT coalesce(signup_source, 'unknown') AS source,
               count(*)::int AS n,
               count(*) FILTER (WHERE signup_utm IS NOT NULL)::int AS tagged
        FROM users
        WHERE role = 'author' AND created_at > now() - interval '30 days'
        GROUP BY 1 ORDER BY 2 DESC
      `)) as unknown as { source: string; n: number; tagged: number }[])
    : [];

  return (
    <>
      <PageHeader title="Overview" description={`Signed in as ${user.fullName} (${user.role.replace("_", " ")}).`} />
      {admin && !isLipilaConfigured() && (
        <Alert tone="warning" className="mb-6">
          Lipila is not configured — checkout will refuse to take payments until <code>LIPILA_API_KEY</code> is set. See <Link href="/admin/settings" className="underline">Settings</Link>.
        </Alert>
      )}
      {admin && isLipilaConfigured() && lipila.environment === "sandbox" && (
        <Alert tone="info" className="mb-6">Payments are running against the Lipila <strong>sandbox</strong>. No real money is collected.</Alert>
      )}
      {Number(counts.live_uncategorised) > 0 && (
        <Alert tone="warning" className="mb-6">
          {counts.live_uncategorised} live {Number(counts.live_uncategorised) === 1 ? "book has" : "books have"} no category, so readers browsing categories can&apos;t find {Number(counts.live_uncategorised) === 1 ? "it" : "them"}.{" "}
          <Link href="/admin/books?status=uncategorised" className="underline">Fix now</Link>
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Published books" value={counts.published} />
        <StatCard label="Awaiting review" value={counts.pending} hint={`${counts.changes} edit(s) pending`} />
        <StatCard label="Authors" value={counts.authors} />
        <StatCard label="Readers" value={counts.readers} />
        {admin && totals && (
          <>
            <StatCard label="Paid orders" value={counts.orders} hint={`${counts.orders30} in last 30 days`} />
            <StatCard label="Gross sales" value={formatMoney(totals.grossMinor)} hint={`${formatMoney(Number(counts.gross30))} last 30 days`} />
            <StatCard label="Platform commission" value={formatMoney(totals.platformMinor)} />
            <StatCard label="Author earnings" value={formatMoney(totals.authorsMinor)} hint={`${formatMoney(totals.paidOutMinor)} paid out · ${totals.pendingWithdrawals} pending`} />
          </>
        )}
      </div>

      {admin && (
        <section className="mt-12">
          <h2 className="mb-1 text-2xl text-forest">How new authors found us</h2>
          <p className="mb-4 text-sm text-ink-soft">
            Authors who joined in the last 30 days, by their answer to &ldquo;How did you hear about us?&rdquo;. &ldquo;Via tagged link&rdquo; counts sign-ups that arrived through a link with campaign tags (e.g. an ad).
          </p>
          {sources.length ? (
            <Table>
              <thead><tr><th>Answer</th><th>Authors</th><th>Via tagged link</th></tr></thead>
              <tbody>
                {sources.map((r) => (
                  <tr key={r.source}>
                    <td>{r.source === "unknown" ? "Not asked (joined before the question)" : signupSourceLabel(r.source)}</td>
                    <td>{r.n}</td>
                    <td>{r.tagged}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-ink-soft">No new authors in the last 30 days.</p>
          )}
        </section>
      )}

      <section className="mt-12">
        <h2 className="mb-4 text-2xl text-forest">Review queue</h2>
        {queue.length ? (
          <Table>
            <thead>
              <tr><th>Title</th><th>Author</th><th>Status</th><th>Submitted</th></tr>
            </thead>
            <tbody>
              {queue.map((b) => (
                <tr key={b.id}>
                  <td><Link className="text-forest hover:underline" href={`/admin/books/${b.id}`}>{b.title}</Link></td>
                  <td>{b.authorName}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>{b.submittedAt ? formatDateTime(b.submittedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="text-sm text-ink-soft">Nothing waiting for review.</p>
        )}
      </section>

      {admin && (
        <section className="mt-12">
          <h2 className="mb-4 text-2xl text-forest">Recent paid orders</h2>
          {recentOrders.length ? (
            <Table>
              <thead>
                <tr><th>Reference</th><th>Customer</th><th>Total</th><th>Paid</th></tr>
              </thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td><Link className="font-mono text-xs text-forest hover:underline" href={`/admin/orders/${o.reference}`}>{o.reference}</Link></td>
                    <td>{o.customerName}</td>
                    <td>{formatMoney(o.totalMinor, o.currency)}</td>
                    <td>{o.paidAt ? formatDateTime(o.paidAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-ink-soft">No paid orders yet.</p>
          )}
        </section>
      )}
    </>
  );
}
