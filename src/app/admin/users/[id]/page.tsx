import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  adminCreateBookForAuthorAction,
  setUserRoleAction,
  setUserStatusAction,
  toggleFeaturedAuthorAction,
  verifyUserEmailAction,
} from "@/actions/admin";
import { authorOverview, authorSales } from "@/server/author-stats";
import { getAuthorBalances, owedMinor } from "@/server/earnings";
import { PhoneLinks } from "@/components/admin/phone-links";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { RecordPayoutForm } from "@/components/admin/record-payout-form";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge, Card, StatCard, StatusBadge, Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { signupSourceLabel } from "@/lib/signup-sources";
import { countryName, formatDate, formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../../guard";

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!user) notFound();
  const isAuthor = user.role === "author";
  const [profile] = isAuthor ? await db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, id)) : [];
  const categories = isAuthor
    ? await db
        .select({ id: schema.bookCategories.id, name: schema.bookCategories.name })
        .from(schema.bookCategories)
        .where(eq(schema.bookCategories.isActive, true))
        .orderBy(schema.bookCategories.sortOrder)
    : [];
  const [overview, balances, sales, books, orders, withdrawals, [library]] = await Promise.all([
    isAuthor ? authorOverview(id) : null,
    isAuthor ? getAuthorBalances(id) : null,
    isAuthor ? authorSales(id, 15) : [],
    isAuthor ? db.select().from(schema.books).where(eq(schema.books.authorId, id)).orderBy(desc(schema.books.updatedAt)) : [],
    db.select().from(schema.orders).where(eq(schema.orders.userId, id)).orderBy(desc(schema.orders.createdAt)).limit(15),
    isAuthor ? db.select().from(schema.withdrawalRequests).where(eq(schema.withdrawalRequests.authorId, id)).orderBy(desc(schema.withdrawalRequests.createdAt)).limit(10) : [],
    db.select({ n: sql<number>`count(*)::int` }).from(schema.readerLibraries).where(eq(schema.readerLibraries.userId, id)),
  ]);
  const self = me.id === user.id;

  return (
    <>
      <PageHeader
        title={user.fullName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {user.email} · {user.phone && <><PhoneLinks phone={user.phone} country={user.country} /> · </>}<span className="capitalize">{user.role.replace("_", " ")}</span> · <StatusBadge status={user.status} />
            {!user.emailVerifiedAt && <Badge tone="warning">email unverified</Badge>}
          </span>
        }
      />
      <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Joined" value={formatDate(user.createdAt, { day: "numeric", month: "short", year: "numeric" })} />
        <StatCard label="Last sign-in" value={user.lastLoginAt ? formatDate(user.lastLoginAt, { day: "numeric", month: "short" }) : "—"} />
        <StatCard label="Country" value={countryName(user.country)} />
        <StatCard label="Books in library" value={library?.n ?? 0} />
      </div>
      <p className="mt-4 text-sm text-ink-soft">
        <span className="font-medium text-charcoal">Heard about us:</span> {signupSourceLabel(user.signupSource)}
        {user.signupSourceDetail && <> — &ldquo;{user.signupSourceDetail}&rdquo;</>}
        {user.signupUtm && (
          <span className="ml-2 font-mono text-xs">
            · came from link: {[user.signupUtm.utm_source, user.signupUtm.utm_medium, user.signupUtm.utm_campaign, user.signupUtm.utm_content].filter(Boolean).join(" / ")}
          </span>
        )}
      </p>

      {isAuthor && overview && balances && (
        <section className="mt-10">
          <h2 className="mb-4 text-2xl text-forest">Author</h2>
          {profile && (
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              Public profile: <Link href={`/authors/${profile.slug}`} className="text-forest underline">{profile.displayName}</Link>
              <form action={toggleFeaturedAuthorAction}>
                <input type="hidden" name="userId" value={user.id} />
                <SubmitButton size="sm" variant={profile.isFeatured ? "primary" : "secondary"}>{profile.isFeatured ? "★ Featured — remove" : "Feature this author"}</SubmitButton>
              </form>
              <span className="text-ink-soft">Payout method: {profile.payoutMethod ?? "not set"}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Published" value={overview.published} hint={`${overview.total} total · ${overview.inReview} in review`} />
            <StatCard label="Copies sold" value={overview.copiesSold} hint={`${overview.followers} followers`} />
            <StatCard label="Total earned" value={formatMoney(balances.totalEarnedMinor)} hint={`${formatMoney(balances.pendingMinor)} on hold`} />
            <StatCard label="Available" value={formatMoney(balances.availableMinor)} hint={`${formatMoney(balances.withdrawnMinor)} paid · ${formatMoney(balances.inFlightMinor)} in progress`} />
          </div>
          <Card className="mt-6 p-6">
            <h3 className="mb-1 text-xl text-forest">Record a payout you&apos;ve already made</h3>
            <p className="mb-4 text-sm text-ink-soft">
              Paid this author directly (mobile money, bank or cash) without a withdrawal request? Record it here so their
              balance goes down and they can see it. Currently owed: <strong className="text-ink">{formatMoney(owedMinor(balances))}</strong>
              {Math.min(balances.pendingMinor, owedMinor(balances)) > 0 && (
                <> (of which {formatMoney(Math.min(balances.pendingMinor, owedMinor(balances)))} is still in the 7-day hold — you can pay it early)</>
              )}.
            </p>
            {owedMinor(balances) > 0 ? (
              <RecordPayoutForm
                authorId={user.id}
                defaultAmount={(owedMinor(balances) / 100).toFixed(2)}
                defaultMethod={profile?.payoutMethod === "bank" ? "bank" : "mobile_money"}
                today={new Date().toISOString().slice(0, 10)}
              />
            ) : (
              <p className="text-sm text-ink-soft">Nothing is owed to this author right now.</p>
            )}
          </Card>
          {user.status === "active" && (
            <Card className="mt-6 p-6">
              <h3 className="mb-1 text-xl text-forest">Add a book for this author</h3>
              <p className="mb-4 text-sm text-ink-soft">
                For authors who send you their manuscript. The book is theirs — it appears in their dashboard and they
                earn from every sale. You&apos;ll upload the PDF and cover on the next screen, then approve it.
              </p>
              <ActionForm action={adminCreateBookForAuthorAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_2fr_1fr_auto] lg:items-end">
                <input type="hidden" name="authorId" value={user.id} />
                <Field label="Book title" htmlFor="nb-title" required>
                  <Input id="nb-title" name="title" required maxLength={200} />
                </Field>
                <Field label="Author name on the cover" htmlFor="nb-author" required>
                  <Input id="nb-author" name="authorName" required defaultValue={profile?.displayName ?? user.fullName} maxLength={160} />
                </Field>
                <Field label="Category" htmlFor="nb-category" required>
                  <Select id="nb-category" name="categoryId" required defaultValue="">
                    <option value="" disabled>Choose…</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Price (ZMW)" htmlFor="nb-price" required>
                  <Input id="nb-price" name="price" inputMode="decimal" required placeholder="30" />
                </Field>
                <SubmitButton pendingLabel="Creating…">Create book</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {books.length > 0 && (
            <Table className="mt-6">
              <thead><tr><th>Book</th><th>Status</th><th>Sales</th></tr></thead>
              <tbody>
                {books.map((b) => (
                  <tr key={b.id}>
                    <td><Link href={`/admin/books/${b.id}`} className="text-forest hover:underline">{b.title}</Link></td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>{b.salesCount}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {sales.length > 0 && (
            <Table className="mt-6">
              <thead><tr><th>Date</th><th>Order</th><th>Book</th><th>Gross</th><th>Commission</th><th>Author</th></tr></thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap">{formatDate(s.createdAt, { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td><Link className="font-mono text-xs text-forest" href={`/admin/orders/${s.orderReference}`}>{s.orderReference}</Link></td>
                    <td>{s.title}</td>
                    <td>{formatMoney(s.grossMinor, s.currency)}</td>
                    <td>{formatMoney(s.platformMinor, s.currency)} ({s.commissionBps / 100}%)</td>
                    <td>{formatMoney(s.authorMinor, s.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {withdrawals.length > 0 && (
            <Table className="mt-6">
              <thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td>{formatDateTime(w.createdAt)}</td>
                    <td>{formatMoney(w.amountMinor, w.currency)}</td>
                    <td><StatusBadge status={w.status} /></td>
                    <td>{w.payoutReference ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      )}

      {orders.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-2xl text-forest">Orders</h2>
          <Table>
            <thead><tr><th>Reference</th><th>Status</th><th>Total</th><th>Date</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><Link className="font-mono text-xs text-forest" href={`/admin/orders/${o.reference}`}>{o.reference}</Link></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td>{formatMoney(o.totalMinor, o.currency)}</td>
                  <td>{formatDateTime(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      )}

      {!self && (
        <section className="mt-10 grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <h2 className="mb-4 text-2xl text-forest">Account status</h2>
            {user.status === "suspended" && user.suspendedReason && <p className="mb-4 text-sm text-danger">Suspended: {user.suspendedReason}</p>}
            <ActionForm action={setUserStatusAction} className="space-y-3">
              <input type="hidden" name="userId" value={user.id} />
              {user.status === "active" ? (
                <>
                  <input type="hidden" name="status" value="suspended" />
                  <Field label="Reason for suspension" htmlFor="reason" required>
                    <Input id="reason" name="reason" required minLength={5} />
                  </Field>
                  <SubmitButton variant="danger" confirm="Suspend this account and sign it out everywhere?">Suspend account</SubmitButton>
                </>
              ) : (
                <>
                  <input type="hidden" name="status" value="active" />
                  <SubmitButton>Reactivate account</SubmitButton>
                </>
              )}
            </ActionForm>
          </Card>
          {!user.emailVerifiedAt && (
            <Card className="p-6">
              <h2 className="mb-2 text-2xl text-forest">Email verification</h2>
              <p className="mb-4 text-sm text-ink-soft">
                Only do this if you have confirmed that {user.email} belongs to this person, for example by phone. It is recorded in the audit log.
              </p>
              <ActionForm action={verifyUserEmailAction}>
                <input type="hidden" name="userId" value={user.id} />
                <SubmitButton variant="secondary" confirm={`Mark ${user.email} as verified?`}>Mark email as verified</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {me.role === "super_admin" && (
            <Card className="p-6">
              <h2 className="mb-4 text-2xl text-forest">Role</h2>
              <ActionForm action={setUserRoleAction} className="space-y-3">
                <input type="hidden" name="userId" value={user.id} />
                <Field label="Role" htmlFor="role" hint="Changing a role signs the user out of all sessions.">
                  <Select id="role" name="role" defaultValue={user.role}>
                    <option value="reader">Reader</option>
                    <option value="author">Author</option>
                    <option value="editor">Editor</option>
                    <option value="admin">Administrator</option>
                    <option value="super_admin">Super Administrator</option>
                  </Select>
                </Field>
                <SubmitButton variant="secondary" confirm="Change this user's role?">Update role</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </section>
      )}
    </>
  );
}
