import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { moderateReviewAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, str } from "@/components/admin/filter-bar";
import { SubmitButton } from "@/components/forms/submit-button";
import { EmptyState, Stars, StatusBadge } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "../guard";

export default async function AdminReviews({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff();
  const status = str((await searchParams).status);
  const r = schema.bookReviews;
  const rows = await db
    .select({ review: r, title: schema.books.title, bookId: schema.books.id, name: schema.users.fullName, email: schema.users.email })
    .from(r)
    .innerJoin(schema.books, eq(schema.books.id, r.bookId))
    .innerJoin(schema.users, eq(schema.users.id, r.userId))
    .where(status === "hidden" || status === "visible" ? eq(r.status, status) : undefined)
    .orderBy(desc(r.createdAt))
    .limit(100);
  return (
    <>
      <PageHeader title="Reviews" description="Only verified purchasers can review. Hide reviews that break the community guidelines." />
      <FilterTabs basePath="/admin/reviews" param="status" current={status} options={[{ value: "", label: "All" }, { value: "visible", label: "Visible" }, { value: "hidden", label: "Hidden" }]} />
      {rows.length === 0 ? (
        <EmptyState title="No reviews yet." />
      ) : (
        <ul className="divide-y divide-forest/10 border-y hairline">
          {rows.map(({ review, title, bookId, name, email }) => (
            <li key={review.id} className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Stars value={review.rating} />
                  <Link href={`/admin/books/${bookId}`} className="text-sm font-medium text-forest hover:underline">{title}</Link>
                  <StatusBadge status={review.status} />
                </div>
                <div className="flex gap-2">
                  <form action={moderateReviewAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <input type="hidden" name="op" value={review.status === "visible" ? "hide" : "show"} />
                    <SubmitButton size="sm" variant="secondary">{review.status === "visible" ? "Hide" : "Show"}</SubmitButton>
                  </form>
                  <form action={moderateReviewAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <input type="hidden" name="op" value="delete" />
                    <SubmitButton size="sm" variant="danger" confirm="Delete this review permanently?">Delete</SubmitButton>
                  </form>
                </div>
              </div>
              {review.title && <p className="mt-2 font-medium">{review.title}</p>}
              <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{review.body}</p>
              <p className="mt-2 text-xs text-sage-dark">{name} · {email} · {formatDateTime(review.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
