import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { BookCover } from "@/components/books/book-cover";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, StatusBadge } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export default async function MyBooksPage() {
  const user = await requireUser({ roles: ["author"] });
  const books = await db.select().from(schema.books).where(eq(schema.books.authorId, user.id)).orderBy(desc(schema.books.updatedAt));
  return (
    <>
      <PageHeader title="My books" description="Drafts, submissions and published titles." actions={<ButtonLink href="/dashboard/books/new">Add a new book</ButtonLink>} />
      {books.length ? (
        <ul className="divide-y divide-forest/10 border-y hairline">
          {books.map((b) => (
            <li key={b.id} className="grid grid-cols-[56px_1fr_auto] items-center gap-5 py-5">
              <BookCover title={b.title} author={b.authorName} coverUrl={b.coverUrl} sizes="56px" />
              <div className="min-w-0">
                <Link href={`/dashboard/books/${b.id}`} className="font-display text-xl text-charcoal hover:text-forest">
                  {b.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                  <StatusBadge status={b.status} />
                  {b.pendingChanges && <span className="text-warning">Changes awaiting review</span>}
                  <span>{formatMoney(b.promoPriceMinor ?? b.priceMinor, b.currency)}</span>
                  <span>{b.salesCount} sold</span>
                  <span>Updated {formatDate(b.updatedAt, { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                {b.status === "rejected" && b.rejectionReason && <p className="mt-2 text-sm text-danger">Editor&apos;s note: {b.rejectionReason}</p>}
              </div>
              <ButtonLink href={`/dashboard/books/${b.id}`} variant="secondary" size="sm">
                Manage
              </ButtonLink>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No books yet." body="Start with the basics — you can save a draft at any point." action={<ButtonLink href="/dashboard/books/new">Add your first book</ButtonLink>} />
      )}
    </>
  );
}
