import type { Metadata } from "next";
import Link from "next/link";
import { activeCategories, discoverBooks, languagesInCatalogue } from "@/server/catalog";
import { BookGrid } from "@/components/books/book-card";
import { Pagination } from "@/components/books/pagination";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

type SP = { q?: string; category?: string; sort?: string; min?: string; max?: string; language?: string; page?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  return {
    title: sp.q ? `Search: ${sp.q}` : "Discover Books",
    description: "Browse and search books by independent African authors — fiction, poetry, business, history and more.",
    alternates: { canonical: "/discover" },
    robots: sp.q ? { index: false } : undefined,
  };
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [result, categories, languages] = await Promise.all([
    discoverBooks({ ...sp, page }),
    activeCategories(),
    languagesInCatalogue(),
  ]);

  return (
    <div className="container-page py-12 md:py-16">
      <header className="mb-10 max-w-2xl">
        <p className="eyebrow mb-3">The bookstore</p>
        <h1 className="text-5xl text-forest md:text-6xl">{sp.q ? <>Results for &ldquo;{sp.q}&rdquo;</> : "Discover books"}</h1>
        <p className="mt-3 text-ink-soft">
          {result.total} {result.total === 1 ? "title" : "titles"}
          {sp.category ? ` in ${categories.find((c) => c.slug === sp.category)?.name ?? sp.category}` : ""}
        </p>
      </header>

      <form className="mb-12 grid gap-3 border-y hairline py-5 sm:grid-cols-2 lg:grid-cols-[2fr_1.2fr_1fr_0.6fr_0.6fr_1fr_auto]" role="search">
        <Input name="q" type="search" defaultValue={sp.q} placeholder="Title, author, keyword or ISBN" aria-label="Search" />
        <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select name="language" defaultValue={sp.language ?? ""} aria-label="Language">
          <option value="">Any language</option>
          {languages.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Select>
        <Input name="min" type="number" min={0} step="1" defaultValue={sp.min} placeholder="Min K" aria-label="Minimum price" />
        <Input name="max" type="number" min={0} step="1" defaultValue={sp.max} placeholder="Max K" aria-label="Maximum price" />
        <Select name="sort" defaultValue={sp.sort ?? "newest"} aria-label="Sort by">
          <option value="newest">Newest</option>
          <option value="bestselling">Bestselling</option>
          <option value="rating">Top rated</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="title">Title A–Z</option>
        </Select>
        <Button type="submit">Apply</Button>
      </form>

      {result.books.length ? (
        <BookGrid books={result.books} variant="detailed" />
      ) : (
        <EmptyState
          title="No books match your search."
          body="Try a different keyword, remove a filter or browse by category."
          action={
            <Link href="/discover" className="text-sm text-forest underline underline-offset-4">
              Clear all filters
            </Link>
          }
        />
      )}
      <Pagination page={result.page} pages={result.pages} params={{ ...sp, page: undefined }} basePath="/discover" />
    </div>
  );
}
