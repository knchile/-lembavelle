import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { activeCategories, discoverBooks } from "@/server/catalog";
import { BookGrid } from "@/components/books/book-card";
import { Pagination } from "@/components/books/pagination";
import { EmptyState } from "@/components/ui/misc";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; sort?: string }> };

async function getCategory(slug: string) {
  return (await activeCategories()).find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCategory((await params).slug);
  if (!c) return {};
  return {
    title: `${c.name} books`,
    description: c.description ?? `Browse ${c.name} books on lembavelle.`,
    alternates: { canonical: `/categories/${c.slug}` },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const category = await getCategory(slug);
  if (!category) notFound();
  const page = Math.max(1, Number(sp.page) || 1);
  const result = await discoverBooks({ category: slug, sort: sp.sort, page });
  return (
    <div className="container-page py-12 md:py-16">
      <nav className="mb-6 text-xs text-ink-soft" aria-label="Breadcrumb">
        <Link href="/categories" className="hover:text-forest">
          Categories
        </Link>{" "}
        / {category.name}
      </nav>
      <header className="mb-12 flex flex-wrap items-end justify-between gap-6 border-b hairline pb-8">
        <div className="max-w-2xl">
          <h1 className="text-5xl text-forest md:text-6xl">{category.name}</h1>
          {category.description && <p className="mt-3 text-lg text-ink-soft">{category.description}</p>}
        </div>
        <div className="flex gap-4 text-sm">
          {[
            ["newest", "Newest"],
            ["bestselling", "Bestselling"],
            ["rating", "Top rated"],
          ].map(([v, l]) => (
            <Link
              key={v}
              href={`/categories/${slug}${v === "newest" ? "" : `?sort=${v}`}`}
              className={(sp.sort ?? "newest") === v ? "text-forest underline underline-offset-4" : "text-ink-soft hover:text-forest"}
            >
              {l}
            </Link>
          ))}
        </div>
      </header>
      {result.books.length ? (
        <BookGrid books={result.books} variant="detailed" />
      ) : (
        <EmptyState title={`No ${category.name} titles yet.`} body="New books are published every week. Check back soon or explore another category." />
      )}
      <Pagination page={result.page} pages={result.pages} params={{ sort: sp.sort }} basePath={`/categories/${slug}`} />
    </div>
  );
}
