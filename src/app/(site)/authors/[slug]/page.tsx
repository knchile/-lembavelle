import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { authorBySlug, booksByAuthor } from "@/server/catalog";
import { getCurrentUser } from "@/server/auth";
import { toggleFollowAction } from "@/actions/public";
import { BookGrid } from "@/components/books/book-card";
import { AuthorAvatar } from "@/components/layout/cards";
import { EmptyState } from "@/components/ui/misc";
import { Button, ButtonLink } from "@/components/ui/button";
import { renderMarkdown } from "@/lib/markdown";
import { countryName, plainText, truncate } from "@/lib/utils";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await authorBySlug((await params).slug);
  if (!a) return { title: "Author not found" };
  const description = truncate(a.introduction || plainText(a.biography ?? "") || `Books by ${a.displayName} on lembavelle.`, 160);
  return {
    title: a.displayName,
    description,
    alternates: { canonical: `/authors/${a.slug}` },
    openGraph: { type: "profile", title: a.displayName, description, images: a.photoUrl ? [a.photoUrl] : undefined },
  };
}

const SOCIAL: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", x: "X", linkedin: "LinkedIn", tiktok: "TikTok", youtube: "YouTube" };

export default async function AuthorPage({ params }: Props) {
  const author = await authorBySlug((await params).slug);
  if (!author) notFound();
  const [books, user] = await Promise.all([booksByAuthor(author.userId), getCurrentUser()]);
  const following = user
    ? (
        await db
          .select()
          .from(schema.authorFollows)
          .where(and(eq(schema.authorFollows.readerId, user.id), eq(schema.authorFollows.authorId, author.userId)))
      ).length > 0
    : false;
  const socials = Object.entries(author.socialLinks ?? {}).filter(([, v]) => /^https?:\/\//.test(v));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: author.displayName,
    image: author.photoUrl ?? undefined,
    url: `${env.appUrl}/authors/${author.slug}`,
    sameAs: [author.website, ...socials.map(([, v]) => v)].filter(Boolean),
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="border-b hairline bg-cream/60">
        <div className="container-page grid gap-10 py-14 md:grid-cols-[auto_1fr] md:items-center md:py-20">
          <AuthorAvatar name={author.displayName} photoUrl={author.photoUrl} size={168} />
          <div>
            <p className="eyebrow">
              {countryName(author.country)} · {books.length} published {books.length === 1 ? "book" : "books"}
            </p>
            <h1 className="mt-3 text-5xl text-forest md:text-6xl">{author.displayName}</h1>
            {author.introduction && <p className="mt-4 max-w-2xl font-display text-2xl italic leading-snug text-ink-soft">{author.introduction}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-4 text-sm">
              {user && user.id !== author.userId ? (
                <form action={toggleFollowAction}>
                  <input type="hidden" name="authorId" value={author.userId} />
                  <Button variant={following ? "secondary" : "primary"} size="sm">
                    {following ? "Following" : "Follow author"}
                  </Button>
                </form>
              ) : !user ? (
                <ButtonLink href={`/sign-in?next=/authors/${author.slug}`} size="sm" variant="secondary">
                  Sign in to follow
                </ButtonLink>
              ) : null}
              {author.website && /^https?:\/\//.test(author.website) && (
                <a href={author.website} target="_blank" rel="noopener noreferrer nofollow" className="text-forest underline underline-offset-4">
                  Website
                </a>
              )}
              {socials.map(([k, v]) => (
                <a key={k} href={v} target="_blank" rel="noopener noreferrer nofollow" className="text-forest underline underline-offset-4">
                  {SOCIAL[k] ?? k}
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
      <div className="container-page grid gap-14 py-14 lg:grid-cols-12">
        {author.biography && (
          <section className="lg:col-span-4">
            <h2 className="mb-4 text-3xl text-forest">Biography</h2>
            <div className="prose-lv text-base" dangerouslySetInnerHTML={{ __html: renderMarkdown(author.biography) }} />
          </section>
        )}
        <section className={author.biography ? "lg:col-span-8" : "lg:col-span-12"}>
          <h2 className="mb-8 text-3xl text-forest">Published books</h2>
          {books.length ? (
            <BookGrid books={books} variant="detailed" className="lg:grid-cols-3 xl:grid-cols-3" />
          ) : (
            <EmptyState title="No published books yet." body="Follow this author to be notified when their first book is released." />
          )}
        </section>
      </div>
    </div>
  );
}
