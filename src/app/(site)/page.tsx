import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState, SectionHeading } from "@/components/ui/misc";
import { BookGrid, Price } from "@/components/books/book-card";
import { BookCover } from "@/components/books/book-cover";
import { AddToCartButton } from "@/components/books/add-to-cart-button";
import { ArticleCard, AuthorCard } from "@/components/layout/cards";
import { NewsletterForm } from "@/components/layout/newsletter-form";
import {
  activeBanners,
  activeCategories,
  bestsellers,
  featuredAuthors,
  featuredBooks,
  publishedArticles,
  recentBooks,
} from "@/server/catalog";
import { truncate } from "@/lib/utils";


export default async function HomePage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const [featured, recent, best, categories, authors, banners, articles] = await Promise.all([
    featuredBooks(8),
    recentBooks(10),
    bestsellers(5),
    activeCategories(),
    featuredAuthors(4),
    activeBanners("promo"),
    publishedArticles({ limit: 3 }),
  ]);
  const heroBooks = (featured.length ? featured : recent).slice(0, 3);
  const spotlight = featured[0];

  return (
    <>
      {denied && (
        <div className="container-page pt-6">
          <Alert tone="warning">
            Your account doesn&apos;t have access to that page. If you were trying to reach the author dashboard, sign out and
            sign in with your author account.
          </Alert>
        </div>
      )}
      {/* Hero */}
      <section className="relative overflow-hidden border-b hairline">
        <div className="container-page grid items-center gap-14 py-16 md:py-24 lg:grid-cols-12 lg:py-28">
          <div className="animate-fade-up lg:col-span-6">
            <p className="eyebrow mb-6">Inspired by Lemba and Novelle</p>
            <h1 className="text-[2.9rem] leading-[1.02] text-forest sm:text-6xl lg:text-[4.6rem]">
              Every story deserves to be <em className="font-normal italic text-forest-700">read.</em>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-ink-soft">
              Discover extraordinary stories, explore new perspectives and experience the world through the words of
              independent African authors.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href="/discover" size="lg">
                Explore Books
              </ButtonLink>
              <ButtonLink href="/become-an-author" variant="secondary" size="lg">
                Publish Your Book
              </ButtonLink>
            </div>
          </div>
          <div className="relative lg:col-span-6">
            <div className="absolute -right-24 -top-10 hidden h-[130%] w-[85%] bg-cream lg:block" aria-hidden />
            {heroBooks.length > 0 ? (
              <div className="relative mx-auto flex max-w-lg items-end justify-center gap-4 sm:gap-6">
                {heroBooks.map((b, i) => (
                  <Link
                    key={b.id}
                    href={`/books/${b.slug}`}
                    className={`block transition-transform duration-500 hover:-translate-y-2 ${i === 1 ? "w-[40%]" : "w-[30%]"} ${i === 0 ? "mb-10" : i === 2 ? "mb-4" : ""}`}
                    style={{ animation: `fade-up .8s ${0.15 * i + 0.2}s both cubic-bezier(.2,.7,.2,1)` }}
                  >
                    <BookCover title={b.title} author={b.authorName} coverUrl={b.coverUrl} priority sizes="200px" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="relative mx-auto max-w-sm border hairline bg-forest p-10 text-ivory">
                <p className="font-display text-3xl leading-tight">A world within words.</p>
                <p className="mt-4 text-sm text-ivory/70">Our first titles are being reviewed by our editors. Be among the first authors to publish.</p>
                <ButtonLink href="/register/author" variant="light" className="mt-6">
                  Become an author
                </ButtonLink>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Promotional banners (CMS) */}
      {banners.length > 0 && (
        <section className="container-page mt-12 grid gap-4 md:grid-cols-2">
          {banners.slice(0, 2).map((bn) => (
            <div key={bn.id} className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-forest p-8 text-ivory md:p-10">
              {bn.imageUrl && (
                <Image src={bn.imageUrl} alt="" fill sizes="(min-width:768px) 50vw, 100vw" className="-z-10 object-cover opacity-25" />
              )}
              <div>
                {bn.eyebrow && <p className="eyebrow mb-3 text-sage">{bn.eyebrow}</p>}
                <p className="font-display text-3xl leading-tight">{bn.title}</p>
                {bn.body && <p className="mt-3 max-w-md text-sm text-ivory/75">{bn.body}</p>}
              </div>
              {bn.ctaHref && bn.ctaLabel && (
                <Link href={bn.ctaHref} className="inline-flex items-center gap-2 text-sm font-medium text-ivory underline-offset-4 hover:underline">
                  {bn.ctaLabel} <ArrowRight size={15} />
                </Link>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Featured books */}
      <section className="container-page pt-20 md:pt-28">
        <SectionHeading
          eyebrow="Editors' selection"
          title="Featured books"
          action={
            <Link href="/discover" className="text-sm font-medium text-forest underline-offset-4 hover:underline">
              Browse all books →
            </Link>
          }
        />
        {spotlight ? (
          <div className="space-y-14">
            <article className="grid items-center gap-8 border hairline bg-white p-6 sm:grid-cols-[160px_minmax(0,1fr)] sm:p-8 md:grid-cols-[200px_minmax(0,1fr)] lg:gap-12 lg:p-10">
              <Link href={`/books/${spotlight.slug}`} className="mx-auto block w-40 sm:w-full">
                <BookCover title={spotlight.title} author={spotlight.authorName} coverUrl={spotlight.coverUrl} sizes="200px" />
              </Link>
              <div className="min-w-0">
                <p className="eyebrow">
                  Spotlight{(spotlight.genre || spotlight.categoryName) && <> · {spotlight.genre || spotlight.categoryName}</>}
                </p>
                <h3 className="mt-2 line-clamp-2 font-display text-3xl leading-tight text-forest md:text-4xl">{spotlight.title}</h3>
                <p className="mt-1 text-sm text-ink-soft">by {spotlight.authorName}</p>
                <p className="mt-4 line-clamp-4 max-w-2xl text-sm leading-relaxed text-ink-soft md:text-base">
                  {truncate(spotlight.description.replace(/[#*_>]/g, ""), 420)}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                  <Price priceMinor={spotlight.priceMinor} promoPriceMinor={spotlight.promoPriceMinor} currency={spotlight.currency} className="text-xl" />
                  <div className="flex flex-wrap gap-3">
                    <ButtonLink href={`/books/${spotlight.slug}`} variant="secondary">
                      View book
                    </ButtonLink>
                    <AddToCartButton bookId={spotlight.id} />
                  </div>
                </div>
              </div>
            </article>
            {featured.length > 1 && <BookGrid books={featured.slice(1, 7)} variant="detailed" className="sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" />}
          </div>
        ) : recent.length ? (
          <BookGrid books={recent.slice(0, 5)} variant="detailed" />
        ) : (
          <EmptyState
            title="The shelves are being stocked."
            body="Our editors are reviewing the first submissions. Authors — your book could be among the first featured."
            action={<ButtonLink href="/register/author">Publish your book</ButtonLink>}
          />
        )}
      </section>

      {/* Categories */}
      <section className="mt-24 bg-cream/70 py-20 md:mt-28">
        <div className="container-page">
          <SectionHeading eyebrow="Explore" title="Find your next world" />
          <ul className="grid grid-cols-2 border-l border-t hairline sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.id} className="border-b border-r hairline bg-ivory">
                <Link href={`/categories/${c.slug}`} className="group flex h-full flex-col justify-between gap-6 p-5 transition-colors hover:bg-forest md:p-7">
                  <span className="font-display text-xl leading-tight text-forest group-hover:text-ivory md:text-2xl">{c.name}</span>
                  <span className="flex items-center justify-between text-xs text-sage-dark group-hover:text-sage">
                    {c.count} {c.count === 1 ? "title" : "titles"}
                    <ArrowRight size={14} className="-translate-x-2 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Featured authors */}
      {authors.length > 0 && (
        <section className="container-page pt-24">
          <SectionHeading
            eyebrow="The voices"
            title="Featured authors"
            action={
              <Link href="/authors" className="text-sm font-medium text-forest underline-offset-4 hover:underline">
                All authors →
              </Link>
            }
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {authors.map((a) => (
              <AuthorCard key={a.userId} author={a} />
            ))}
          </div>
        </section>
      )}

      {/* Recently published */}
      {recent.length > 0 && (
        <section className="container-page pt-24">
          <SectionHeading eyebrow="Fresh ink" title="Recently published" />
          <BookGrid books={recent} />
        </section>
      )}

      {/* Bestsellers */}
      {best.length > 0 && (
        <section className="container-page pt-24">
          <SectionHeading eyebrow="What readers are buying" title="Bestsellers" />
          <ol className="divide-y divide-forest/10 border-y hairline">
            {best.map((b, i) => (
              <li key={b.id} className="grid grid-cols-[auto_64px_1fr_auto] items-center gap-4 py-5 sm:gap-8">
                <span className="w-8 font-display text-4xl text-sage">{i + 1}</span>
                <Link href={`/books/${b.slug}`}>
                  <BookCover title={b.title} author={b.authorName} coverUrl={b.coverUrl} sizes="64px" />
                </Link>
                <div className="min-w-0">
                  <Link href={`/books/${b.slug}`} className="block truncate font-display text-xl text-charcoal hover:text-forest sm:text-2xl">
                    {b.title}
                  </Link>
                  <p className="text-sm text-ink-soft">{b.authorName}</p>
                </div>
                <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-4">
                  <Price priceMinor={b.priceMinor} promoPriceMinor={b.promoPriceMinor} currency={b.currency} className="text-sm" />
                  <AddToCartButton bookId={b.id} compact />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* The Reading Room */}
      {articles.length > 0 && (
        <section className="container-page pt-24">
          <SectionHeading
            eyebrow="The Reading Room"
            title="Stories about stories"
            action={
              <Link href="/reading-room" className="text-sm font-medium text-forest underline-offset-4 hover:underline">
                Visit the magazine →
              </Link>
            }
          />
          <div className="grid gap-10 md:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </section>
      )}

      {/* Newsletter */}
      <section className="container-page pt-24">
        <div className="grid gap-10 bg-forest px-6 py-14 text-ivory md:px-14 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow mb-4 text-sage">The lembavelle. letter</p>
            <h2 className="text-4xl leading-tight md:text-5xl">New stories, delivered.</h2>
            <p className="mt-4 max-w-md text-ivory/70">
              New book announcements, featured authors, literary news and exclusive offers — once or twice a month. Never spam.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}
