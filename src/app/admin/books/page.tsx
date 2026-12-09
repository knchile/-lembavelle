import Link from "next/link";
import { and, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAdminRole } from "@/server/auth";
import { recomputeBestsellersAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, pageParam, SearchBox, str } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/books/pagination";
import { Badge, StatusBadge, Table } from "@/components/ui/misc";
import { SubmitButton } from "@/components/forms/submit-button";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { requireStaff } from "../guard";

const STATUSES = ["draft", "submitted", "under_review", "approved", "published", "rejected", "unpublished"] as const;
const PER_PAGE = 30;

export default async function AdminBooks({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const status = str(sp.status) || "queue";
  const q = str(sp.q).trim();
  const page = pageParam(sp.page);
  const b = schema.books;

  const conds: SQL[] = [];
  if (status === "queue") conds.push(or(eq(b.status, "submitted"), eq(b.status, "under_review"))!);
  else if (status === "changes") conds.push(isNotNull(b.pendingChanges));
  else if (status === "featured") conds.push(eq(b.isFeatured, true));
  else if (status === "uncategorised") conds.push(isNull(b.categoryId));
  else if ((STATUSES as readonly string[]).includes(status)) conds.push(eq(b.status, status as (typeof STATUSES)[number]));
  if (q) conds.push(or(ilike(b.title, `%${q}%`), ilike(b.authorName, `%${q}%`), ilike(b.isbn, `%${q}%`))!);
  const where = conds.length ? and(...conds) : undefined;

  const [rows, [{ n }], countRows] = await Promise.all([
    db.select().from(b).where(where).orderBy(desc(b.updatedAt)).limit(PER_PAGE).offset((page - 1) * PER_PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(b).where(where),
    db.select({ status: b.status, n: sql<number>`count(*)::int` }).from(b).groupBy(b.status),
  ]);
  const [{ uncategorised }] = await db.select({ uncategorised: sql<number>`count(*)::int` }).from(b).where(isNull(b.categoryId));
  const count = Object.fromEntries(countRows.map((r) => [r.status, r.n])) as Record<string, number>;

  return (
    <>
      <PageHeader
        title="Books"
        description="Moderate submissions, review edits to live books and curate the storefront."
        actions={
          isAdminRole(user.role) ? (
            <form action={recomputeBestsellersAction} className="flex items-center gap-2">
              <input type="hidden" name="top" value="10" />
              <SubmitButton variant="secondary" size="sm" pendingLabel="Updating…">
                Recompute bestsellers (top 10, 30 days)
              </SubmitButton>
            </form>
          ) : undefined
        }
      />
      <FilterTabs
        basePath="/admin/books"
        param="status"
        current={status}
        keep={{ q }}
        options={[
          { value: "queue", label: "Review queue", count: (count.submitted ?? 0) + (count.under_review ?? 0) },
          { value: "changes", label: "Pending edits" },
          { value: "all", label: "All" },
          { value: "featured", label: "Featured" },
          { value: "uncategorised", label: "No category", count: uncategorised },
          ...STATUSES.map((s) => ({ value: s, label: s.replace("_", " "), count: count[s] ?? 0 })),
        ]}
      />
      <SearchBox basePath="/admin/books" q={q} placeholder="Search title, author or ISBN" hidden={{ status }} />
      <Table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Author</th>
            <th>Status</th>
            <th>Price</th>
            <th>Sales</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/admin/books/${r.id}`} className="font-medium text-forest hover:underline">
                  {r.title}
                </Link>
                <div className="mt-1 flex flex-wrap gap-1">
                  {r.pendingChanges && <Badge tone="warning">edits pending</Badge>}
                  {r.isFeatured && <Badge tone="sage">featured</Badge>}
                  {r.isBestseller && <Badge tone="sage">bestseller</Badge>}
                </div>
              </td>
              <td>{r.authorName}</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{formatMoney(r.promoPriceMinor ?? r.priceMinor, r.currency)}</td>
              <td>{r.salesCount}</td>
              <td className="whitespace-nowrap">{formatDate(r.updatedAt, { day: "numeric", month: "short", year: "numeric" })}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="py-10 text-center text-ink-soft">No books match.</td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pagination page={page} pages={Math.ceil(n / PER_PAGE)} params={{ status, q }} basePath="/admin/books" />
    </>
  );
}
