import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { getEntitlement } from "@/server/library";
import { Reader } from "@/components/reader/reader";

export const metadata: Metadata = { title: "Reading", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ReadPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(bookId)) notFound();
  const user = await requireUser({ next: `/read/${bookId}` });
  if (!(await getEntitlement(user, bookId))) redirect("/library?denied=1");
  const [[book], [progress], marks] = await Promise.all([
    db.select({ title: schema.books.title, authorName: schema.books.authorName }).from(schema.books).where(eq(schema.books.id, bookId)),
    db
      .select()
      .from(schema.readingProgress)
      .where(and(eq(schema.readingProgress.userId, user.id), eq(schema.readingProgress.bookId, bookId))),
    db
      .select({ id: schema.bookmarks.id, location: schema.bookmarks.location, label: schema.bookmarks.label })
      .from(schema.bookmarks)
      .where(and(eq(schema.bookmarks.userId, user.id), eq(schema.bookmarks.bookId, bookId)))
      .orderBy(desc(schema.bookmarks.createdAt)),
  ]);
  if (!book) notFound();
  return (
    <Reader
      bookId={bookId}
      title={book.title}
      author={book.authorName}
      backHref="/library"
      sourceUrl={`/api/library/${bookId}/access`}
      initialLocation={progress?.location ?? null}
      initialBookmarks={marks}
    />
  );
}
