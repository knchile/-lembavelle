import type { Metadata } from "next";
import { BookGrid } from "@/components/books/book-card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { audiobooks } from "@/server/catalog";

export const metadata: Metadata = {
  title: "Audiobooks",
  description: "Listen to books by African authors. Buy once on lembavelle and get the eBook and the audiobook.",
  alternates: { canonical: "/audiobooks" },
};
export const dynamic = "force-dynamic";

export default async function AudiobooksPage() {
  const books = await audiobooks();
  return (
    <div className="container-page py-12 md:py-16">
      <header className="mb-12 border-b hairline pb-8">
        <h1 className="text-5xl text-forest md:text-6xl">Audiobooks</h1>
        <p className="mt-3 max-w-2xl text-lg text-ink-soft">Listen on the road, at work or at home. Buy once and you get both the eBook and the audiobook.</p>
      </header>
      {books.length ? (
        <BookGrid books={books} variant="detailed" />
      ) : (
        <EmptyState title="Our first audiobooks are on the way." body="Until then, there is plenty to read." action={<ButtonLink href="/discover">Discover books</ButtonLink>} />
      )}
    </div>
  );
}
