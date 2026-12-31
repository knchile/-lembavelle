import Link from "next/link";
import { requireUser } from "@/server/auth";
import { authorOverview, authorSales, bookPerformance, monthlyEarnings } from "@/server/author-stats";
import { getAuthorBalances } from "@/server/earnings";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState, StatCard, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export default async function DashboardOverview() {
  const user = await requireUser({ roles: ["author"] });
  const [overview, balances, sales, perf, monthly] = await Promise.all([
    authorOverview(user.id),
    getAuthorBalances(user.id),
    authorSales(user.id, 6),
    bookPerformance(user.id),
    monthlyEarnings(user.id, 6),
  ]);
  const [profile] = await db
    .select({ photoUrl: schema.authorProfiles.photoUrl, biography: schema.authorProfiles.biography, introduction: schema.authorProfiles.introduction })
    .from(schema.authorProfiles)
    .where(eq(schema.authorProfiles.userId, user.id));
  const missing = [
    !profile?.photoUrl && "a photo",
    !profile?.introduction && !profile?.biography && "a short bio",
  ].filter(Boolean) as string[];
  const max = Math.max(1, ...monthly.map((m) => Number(m.minor)));

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.fullName.split(" ")[0]}.`}
        description="Your publishing at a glance."
        actions={<ButtonLink href="/dashboard/books/new">Add a new book</ButtonLink>}
      />
      {missing.length > 0 && (
        <Alert tone="info" className="mb-6">
          <span className="font-medium">Complete your author profile.</span> Add {missing.join(" and ")} so readers can get to know you; books by authors with a photo and bio sell better.{" "}
          <Link href="/dashboard/profile" className="font-medium text-forest underline underline-offset-4">
            Update my profile →
          </Link>
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Books published" value={overview.published} hint={`${overview.inReview} in review · ${overview.total} total`} />
        <StatCard label="Copies sold" value={overview.copiesSold} />
        <StatCard label="Total earnings" value={formatMoney(balances.totalEarnedMinor)} hint={`${formatMoney(balances.withdrawnMinor)} withdrawn`} />
        <StatCard label="Available balance" value={formatMoney(balances.availableMinor)} hint={`${formatMoney(balances.pendingMinor)} pending clearance`} />
      </div>

      <div className="mt-10 grid gap-8 xl:grid-cols-5">
        <section className="xl:col-span-3">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-2xl text-forest">Recent sales</h2>
            <Link href="/dashboard/sales" className="text-sm text-forest underline-offset-4 hover:underline">
              Sales history →
            </Link>
          </div>
          {sales.length ? (
            <Table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Book</th>
                  <th>Order</th>
                  <th className="text-right">Your earnings</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap">{formatDate(s.createdAt, { day: "numeric", month: "short" })}</td>
                    <td>{s.title}</td>
                    <td className="font-mono text-xs">{s.orderReference}</td>
                    <td className="text-right font-medium">{formatMoney(s.authorMinor, s.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No sales yet." body="Once readers buy your books, each sale appears here with your share." />
          )}
        </section>
        <section className="xl:col-span-2">
          <h2 className="mb-4 text-2xl text-forest">Earnings, last 6 months</h2>
          <div className="border hairline bg-white p-5">
            {monthly.length ? (
              <ul className="space-y-3">
                {monthly.map((m) => (
                  <li key={m.month} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 text-sm">
                    <span className="text-ink-soft">{m.month}</span>
                    <span className="h-2 bg-cream">
                      <span className="block h-2 bg-forest" style={{ width: `${(Number(m.minor) / max) * 100}%` }} />
                    </span>
                    <span className="font-medium">{formatMoney(Number(m.minor))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">No earnings recorded yet.</p>
            )}
          </div>
          <h2 className="mb-4 mt-8 text-2xl text-forest">Reader activity</h2>
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Followers" value={overview.followers} />
            <StatCard label="Reviews" value={overview.reviews} />
            <StatCard label="Active readers" value={overview.activeReaders} hint="last 30 days" />
          </div>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl text-forest">Book performance</h2>
        {perf.length ? (
          <Table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th className="text-right">Copies sold</th>
                <th className="text-right">Readers</th>
                <th className="text-right">Rating</th>
                <th className="text-right">Earned</th>
              </tr>
            </thead>
            <tbody>
              {perf.map((b) => (
                <tr key={b.id}>
                  <td>
                    <Link href={`/dashboard/books/${b.id}`} className="text-forest hover:underline">
                      {b.title}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="text-right">{b.salesCount}</td>
                  <td className="text-right">{b.readers}</td>
                  <td className="text-right">{b.ratingCount ? `${(b.ratingAverage / 100).toFixed(1)} (${b.ratingCount})` : "—"}</td>
                  <td className="text-right font-medium">{formatMoney(Number(b.earnedMinor))}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="Your bookshelf is empty." body="Add your first book — save it as a draft and submit when you're ready." action={<ButtonLink href="/dashboard/books/new">Add a book</ButtonLink>} />
        )}
      </section>
    </>
  );
}
