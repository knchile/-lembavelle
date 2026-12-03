import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser, isStaffRole } from "@/server/auth";
import { publishedArticles } from "@/server/catalog";
import { ARTICLE_CATEGORIES, ArticleCard } from "@/components/layout/cards";
import { Alert } from "@/components/ui/misc";
import { renderMarkdown } from "@/lib/markdown";
import { formatDate, plainText, truncate } from "@/lib/utils";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };

async function getArticle(slug: string) {
  const [a] = await db.select().from(schema.blogArticles).where(eq(schema.blogArticles.slug, slug));
  return a ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getArticle((await params).slug);
  if (!a || a.status !== "published") return { title: "Article not found", robots: { index: false } };
  const description = a.seoDescription || a.excerpt || truncate(plainText(a.body), 160);
  return {
    title: a.seoTitle || a.title,
    description,
    alternates: { canonical: `/reading-room/${a.slug}` },
    openGraph: {
      type: "article",
      title: a.title,
      description,
      publishedTime: a.publishedAt?.toISOString(),
      images: a.featuredImageUrl ? [a.featuredImageUrl] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const a = await getArticle((await params).slug);
  if (!a) notFound();
  const user = await getCurrentUser();
  if (a.status !== "published" && !(user && isStaffRole(user.role))) notFound();
  const url = `${env.appUrl}/reading-room/${a.slug}`;
  const more = (await publishedArticles({ limit: 4, category: a.category })).filter((x) => x.slug !== a.slug).slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.excerpt ?? undefined,
    image: a.featuredImageUrl ?? undefined,
    datePublished: a.publishedAt?.toISOString(),
    dateModified: a.updatedAt.toISOString(),
    author: { "@type": "Person", name: a.bylineName ?? "lembavelle. editors" },
    publisher: { "@type": "Organization", name: "lembavelle." },
    mainEntityOfPage: url,
  };
  const share = [
    ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${a.title} ${url}`)}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`],
    ["X", `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(a.title)}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`],
  ];
  return (
    <article className="py-12 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="container-page mx-auto max-w-3xl text-center">
        {a.status !== "published" && <Alert tone="warning" className="mb-6">Draft preview — not visible to the public.</Alert>}
        <Link href={`/reading-room?category=${a.category}`} className="eyebrow hover:text-forest">
          {ARTICLE_CATEGORIES[a.category] ?? a.category}
        </Link>
        <h1 className="mt-4 text-5xl leading-[1.05] text-forest md:text-6xl">{a.title}</h1>
        {a.excerpt && <p className="mt-5 font-display text-2xl italic leading-snug text-ink-soft">{a.excerpt}</p>}
        <p className="mt-6 text-sm text-sage-dark">
          {a.bylineName ?? "lembavelle. editors"} · {formatDate(a.publishedAt ?? a.createdAt)}
        </p>
      </header>
      {a.featuredImageUrl && (
        <div className="container-page mt-10">
          <div className="relative mx-auto aspect-[16/9] max-w-5xl overflow-hidden bg-cream">
            <Image src={a.featuredImageUrl} alt="" fill priority sizes="(min-width:1024px) 1024px, 100vw" className="object-cover" />
          </div>
        </div>
      )}
      <div className="container-page">
        <div className="prose-lv mx-auto mt-12 max-w-2xl" dangerouslySetInnerHTML={{ __html: renderMarkdown(a.body) }} />
        <div className="mx-auto mt-12 flex max-w-2xl flex-wrap items-center gap-4 border-t hairline pt-6 text-sm">
          <span className="eyebrow">Share</span>
          {share.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="text-forest underline-offset-4 hover:underline">
              {label}
            </a>
          ))}
        </div>
        {more.length > 0 && (
          <section className="mx-auto mt-20 max-w-6xl">
            <p className="eyebrow mb-8 border-b hairline pb-4">More from The Reading Room</p>
            <div className="grid gap-10 md:grid-cols-3">
              {more.map((m) => (
                <ArticleCard key={m.slug} article={m} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
