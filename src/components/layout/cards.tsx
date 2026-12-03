import Image from "next/image";
import Link from "next/link";
import type { AuthorCard as AuthorCardData } from "@/server/catalog";
import { countryName, formatDate, truncate } from "@/lib/utils";

export function AuthorAvatar({ name, photoUrl, size = 96 }: { name: string; photoUrl: string | null; size?: number }) {
  return (
    <div className="relative overflow-hidden rounded-full bg-forest" style={{ width: size, height: size }}>
      {photoUrl ? (
        <Image src={photoUrl} alt={name} fill sizes={`${size}px`} className="object-cover grayscale-[15%]" />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-display text-ivory" style={{ fontSize: size * 0.4 }}>
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join("")
            .toUpperCase()}
        </span>
      )}
    </div>
  );
}

export function AuthorCard({ author }: { author: AuthorCardData }) {
  return (
    <article className="group flex flex-col items-center border hairline bg-white px-6 pb-7 pt-9 text-center transition-shadow hover:shadow-[var(--shadow-book)]">
      <AuthorAvatar name={author.displayName} photoUrl={author.photoUrl} size={104} />
      <h3 className="mt-5 font-display text-2xl text-forest">
        <Link href={`/authors/${author.slug}`}>{author.displayName}</Link>
      </h3>
      <p className="eyebrow mt-1 text-[10px]">
        {countryName(author.country)} · {author.bookCount} {author.bookCount === 1 ? "book" : "books"}
      </p>
      <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-ink-soft">
        {truncate(author.introduction || author.biography || "Independent author on lembavelle.", 140)}
      </p>
      <Link href={`/authors/${author.slug}`} className="mt-5 text-sm font-medium text-forest underline-offset-4 group-hover:underline">
        View author profile →
      </Link>
    </article>
  );
}

export type ArticleCardData = {
  slug: string;
  title: string;
  excerpt: string | null;
  featuredImageUrl: string | null;
  category: string;
  bylineName: string | null;
  publishedAt: Date | null;
};

export const ARTICLE_CATEGORIES: Record<string, string> = {
  interviews: "Author interviews",
  reviews: "Book reviews",
  news: "Literary news",
  writing_advice: "Writing advice",
  publishing_guides: "Publishing guides",
  african_literature: "African literature",
  upcoming: "Upcoming books",
  events: "Literary events",
};

export function ArticleCard({ article, large }: { article: ArticleCardData; large?: boolean }) {
  return (
    <article className="group">
      <Link href={`/reading-room/${article.slug}`} className="block overflow-hidden bg-cream">
        <div className={`relative ${large ? "aspect-[16/10]" : "aspect-[4/3]"}`}>
          {article.featuredImageUrl ? (
            <Image src={article.featuredImageUrl} alt="" fill sizes="(min-width:1024px) 40vw, 90vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
          ) : (
            <div className="flex h-full items-end bg-forest p-6">
              <span className="font-display text-5xl text-sage/40">&ldquo;</span>
            </div>
          )}
        </div>
      </Link>
      <p className="eyebrow mt-5">{ARTICLE_CATEGORIES[article.category] ?? article.category}</p>
      <h3 className={`mt-2 font-display leading-tight text-charcoal ${large ? "text-3xl md:text-4xl" : "text-2xl"}`}>
        <Link href={`/reading-room/${article.slug}`} className="hover:text-forest">
          {article.title}
        </Link>
      </h3>
      {article.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-soft">{article.excerpt}</p>}
      <p className="mt-3 text-xs text-sage-dark">
        {article.bylineName && <>{article.bylineName} · </>}
        {formatDate(article.publishedAt)}
      </p>
    </article>
  );
}
