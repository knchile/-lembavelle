import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bookBySlug } from "@/server/catalog";
import { Reader } from "@/components/reader/reader";

export const metadata: Metadata = { title: "Preview", robots: { index: false } };

export default async function PreviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const row = await bookBySlug(slug);
  if (!row || row.book.status !== "published") notFound();
  return (
    <Reader
      sample
      bookId={row.book.id}
      title={row.book.title}
      author={row.book.authorName}
      backHref={`/books/${slug}`}
      sourceUrl={`/api/books/${row.book.id}/sample`}
      initialLocation={null}
      initialBookmarks={[]}
    />
  );
}
