import type { Metadata } from "next";
import Link from "next/link";
import { publishedArticles } from "@/server/catalog";
import { ARTICLE_CATEGORIES, ArticleCard } from "@/components/layout/cards";
import { EmptyState } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "The Reading Room",
  description: "Author interviews, book reviews, literary news, writing advice, publishing guides and African literature features from lembavelle.",
  alternates: { canonical: "/reading-room" },
};
export const revalidate = 120;

export default async function ReadingRoomPage({ searchParams }: { searchParams: Promise<{ category?: string; page?: string }> }) {
  const sp = await searchParams;
  const category = sp.category && sp.category in ARTICLE_CATEGORIES ? sp.category : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const articles = await publishedArticles({ category, limit: 13, page });
  const [lead, ...rest] = articles;
  return (
    <div className="container-page py-12 md:py-16">
      <header className="mb-10 border-b hairline pb-8 text-center">
        <p className="eyebrow mb-3">A literary magazine by lembavelle.</p>
        <h1 className="text-6xl text-forest md:text-7xl">The Reading Room</h1>
        <nav className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm" aria-label="Sections">
          <Link href="/reading-room" className={!category ? "text-forest underline underline-offset-4" : "text-ink-soft hover:text-forest"}>
            All
          </Link>
          {Object.entries(ARTICLE_CATEGORIES).map(([k, v]) => (
            <Link key={k} href={`/reading-room?category=${k}`} className={category === k ? "text-forest underline underline-offset-4" : "text-ink-soft hover:text-forest"}>
              {v}
            </Link>
          ))}
        </nav>
      </header>
      {lead ? (
        <>
          <div className="mb-16">
            <ArticleCard article={lead} large />
          </div>
          <div className="grid gap-x-8 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
            {rest.slice(0, 12).map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
          <div className="mt-14 flex justify-center gap-3 text-sm">
            {page > 1 && <Link className="border hairline px-4 py-2" href={`/reading-room?${new URLSearchParams({ ...(category ? { category } : {}), page: String(page - 1) })}`}>← Newer</Link>}
            {articles.length === 13 && <Link className="border hairline px-4 py-2" href={`/reading-room?${new URLSearchParams({ ...(category ? { category } : {}), page: String(page + 1) })}`}>Older →</Link>}
          </div>
        </>
      ) : (
        <EmptyState title="New stories are being written." body="Interviews, reviews and literary features will appear here soon." />
      )}
    </div>
  );
}
