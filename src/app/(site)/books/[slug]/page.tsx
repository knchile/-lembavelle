import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { BookOpen, Download, Globe2, Headphones, ShieldCheck } from "lucide-react";
import { db, schema } from "@/db";
import { bookBySlug, relatedBooks, visibleReviews } from "@/server/catalog";
import { approvedAudioTracks } from "@/server/audio";
import { formatLength } from "@/lib/audio-format";
import { getCurrentUser, isStaffRole } from "@/server/auth";
import { BookCover } from "@/components/books/book-cover";
import { BookCard, Price } from "@/components/books/book-card";
import { AddToCartButton } from "@/components/books/add-to-cart-button";
import { ReviewForm } from "@/components/books/review-form";
import { AuthorAvatar } from "@/components/layout/cards";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge, SectionHeading, Stars, StatusBadge } from "@/components/ui/misc";
import { renderMarkdown } from "@/lib/markdown";
import { formatMoney, minorToDecimalString } from "@/lib/money";
import { formatDate, plainText, truncate } from "@/lib/utils";
import { env } from "@/lib/env";
import { PixelEventTracker } from "@/components/analytics/pixel-event";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const row = await bookBySlug((await params).slug);
  if (!row || row.book.status !== "published") return { title: "Book not found", robots: { index: false } };
  const { book } = row;
  const description = truncate(plainText(book.description), 160);
  return {
    title: `${book.title} by ${book.authorName}`,
    description,
    alternates: { canonical: `/books/${book.slug}` },
    keywords: book.keywords,
    openGraph: {
      type: "book",
      title: book.title,
      description,
      images: book.coverUrl ? [{ url: book.coverUrl, width: 800, height: 1200, alt: book.title }] : undefined,
    },
  };
}

export default async function BookPage({ params }: Props) {
  const { slug } = await params;
  const row = await bookBySlug(slug);
  if (!row) notFound();
  const { book, category, author } = row;
  const user = await getCurrentUser();
  const isOwner = user?.id === book.authorId;
  const isStaff = user ? isStaffRole(user.role) : false;
  if (book.status !== "published" && !isOwner && !isStaff) notFound();

  const [reviews, related, sample, owned, tracks] = await Promise.all([
    visibleReviews(book.id),
    relatedBooks(book, 5),
    db
      .select({ id: schema.bookFiles.id })
      .from(schema.bookFiles)
      .where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.kind, "sample"))),
    user
      ? db
          .select({ id: schema.readerLibraries.id })
          .from(schema.readerLibraries)
          .where(
            and(
              eq(schema.readerLibraries.bookId, book.id),
              sql`(${schema.readerLibraries.userId} = ${user.id} OR (${user.emailVerifiedAt !== null} AND lower(${schema.readerLibraries.email}) = lower(${user.email})))`,
            ),
          )
      : Promise.resolve([]),
    approvedAudioTracks(book.id),
  ]);
  const audioSample = tracks.find((t) => t.isSample);
  const audioLength = tracks.every((t) => t.durationSeconds !== null) ? tracks.reduce((n, t) => n + (t.durationSeconds ?? 0), 0) : 0;
  const ownsBook = owned.length > 0;
  const myReview = user ? reviews.find((r) => r.userId === user.id) : undefined;
  const rating = book.ratingAverage / 100;
  const effective = book.promoPriceMinor ?? book.priceMinor;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: book.title,
    alternativeHeadline: book.subtitle ?? undefined,
    author: { "@type": "Person", name: book.authorName, url: author ? `${env.appUrl}/authors/${author.slug}` : undefined },
    image: book.coverUrl ?? undefined,
    description: truncate(plainText(book.description), 300),
    inLanguage: book.language,
    isbn: book.isbn ?? undefined,
    numberOfPages: book.pageCount ?? undefined,
    datePublished: book.publicationDate ?? undefined,
    bookEdition: book.edition ?? undefined,
    genre: book.genre ?? category?.name,
    publisher: { "@type": "Organization", name: "lembavelle." },
    url: `${env.appUrl}/books/${book.slug}`,
    offers: {
      "@type": "Offer",
      price: minorToDecimalString(effective),
      priceCurrency: book.currency,
      availability: "https://schema.org/InStock",
      url: `${env.appUrl}/books/${book.slug}`,
    },
    aggregateRating:
      book.ratingCount > 0
        ? { "@type": "AggregateRating", ratingValue: rating.toFixed(1), reviewCount: book.ratingCount }
        : undefined,
  };

  return (
    <div className="container-page py-10 md:py-16">
      {book.status === "published" && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      )}
      {book.status === "published" && (
        <PixelEventTracker
          event="ViewContent"
          params={{ content_ids: [book.id], content_type: "product", content_name: book.title, value: effective / 100, currency: book.currency }}
        />
      )}
      {book.status !== "published" && (
        <Alert tone="warning" className="mb-8">
          Preview — this book is <StatusBadge status={book.status} /> and is not visible to the public.
        </Alert>
      )}
      <nav className="mb-8 text-xs text-ink-soft" aria-label="Breadcrumb">
        <Link href="/discover" className="hover:text-forest">
          Books
        </Link>
        {category && (
          <>
            {" / "}
            <Link href={`/categories/${category.slug}`} className="hover:text-forest">
              {category.name}
            </Link>
          </>
        )}
        {" / "}
        {book.title}
      </nav>

      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-4">
          <div className="mx-auto max-w-[320px] lg:sticky lg:top-28">
            <BookCover title={book.title} author={book.authorName} coverUrl={book.coverUrl} priority sizes="(min-width:1024px) 320px, 70vw" />
            {sample.length > 0 && (
              <ButtonLink href={`/books/${book.slug}/preview`} variant="secondary" className="mt-6 w-full">
                <BookOpen size={16} /> Read a preview
              </ButtonLink>
            )}
            {audioSample && book.status === "published" && (
              <div className="mt-6">
                <p className="mb-2 flex items-center gap-2 text-sm font-medium text-forest">
                  <Headphones size={16} /> Listen to a sample
                </p>
                <audio controls preload="none" src={`/api/audio/${audioSample.id}`} aria-label={`Audio sample: ${audioSample.title}`} className="w-full" />
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {(book.genre || category) && <p className="eyebrow">{book.genre || category?.name}</p>}
          <h1 className="mt-3 break-words text-5xl leading-[1.05] text-forest [overflow-wrap:anywhere] md:text-6xl">{book.title}</h1>
          {book.subtitle && <p className="mt-3 font-display text-2xl italic text-ink-soft">{book.subtitle}</p>}
          <p className="mt-4 text-lg">
            by{" "}
            {author ? (
              <Link href={`/authors/${author.slug}`} className="text-forest underline-offset-4 hover:underline">
                {book.authorName}
              </Link>
            ) : (
              book.authorName
            )}
          </p>
          {book.ratingCount > 0 && (
            <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-ink-soft">
              <Stars value={rating} /> {rating.toFixed(1)} · {book.ratingCount} {book.ratingCount === 1 ? "review" : "reviews"}
            </a>
          )}

          <div className="mt-8 border-y hairline py-6">
            {ownsBook ? (
              <div className="flex flex-wrap items-center gap-4">
                <Badge tone="success">In your library</Badge>
                <ButtonLink href={`/read/${book.id}`} size="lg">
                  <BookOpen size={17} /> Read now
                </ButtonLink>
                {tracks.length > 0 && (
                  <ButtonLink href={`/listen/${book.id}`} size="lg">
                    <Headphones size={17} /> Listen now
                  </ButtonLink>
                )}
                <ButtonLink href="/library" variant="secondary" size="lg">
                  Go to library
                </ButtonLink>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="eyebrow mb-2">{tracks.length > 0 ? "eBook + audiobook" : "eBook"}</p>
                  <Price priceMinor={book.priceMinor} promoPriceMinor={book.promoPriceMinor} currency={book.currency} className="text-2xl" />
                  <AddToCartButton bookId={book.id} className="mt-4" label={book.status === "published" ? "Add to cart" : "Not yet available"} />
                </div>
                {book.physicalAvailable && book.physicalPriceMinor !== null && (
                  <div>
                    <p className="eyebrow mb-2">Print edition</p>
                    <p className="text-2xl font-semibold text-forest">{formatMoney(book.physicalPriceMinor, book.currency)}</p>
                    {book.stockQuantity > 0 ? (
                      <AddToCartButton bookId={book.id} format="physical" className="mt-4" label="Add print copy" />
                    ) : (
                      <p className="mt-4 text-sm text-ink-soft">Currently out of stock.</p>
                    )}
                  </div>
                )}
              </div>
            )}
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-soft">
              <li className="flex items-center gap-1.5">
                <ShieldCheck size={14} /> Secure checkout with mobile money or card
              </li>
              <li className="flex items-center gap-1.5">
                <Globe2 size={14} /> Read online on any device
              </li>
              {tracks.length > 0 && (
                <li className="flex items-center gap-1.5">
                  <Headphones size={14} /> Audiobook included{audioLength > 0 && ` (${formatLength(audioLength)})`}
                </li>
              )}
              {book.allowDownload && (
                <li className="flex items-center gap-1.5">
                  <Download size={14} /> Download included
                </li>
              )}
            </ul>
          </div>

          <section className="mt-10">
            <h2 className="mb-4 text-3xl text-forest">About this book</h2>
            <div className="prose-lv" dangerouslySetInnerHTML={{ __html: renderMarkdown(book.description) }} />
          </section>

          <section className="mt-12">
            <h2 className="mb-4 text-3xl text-forest">Publication details</h2>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-t hairline pt-6 text-sm sm:grid-cols-3">
              {[
                ["Language", book.language],
                ["Category", category?.name],
                ["Genre", book.genre],
                ["Published", book.publicationDate ? formatDate(book.publicationDate) : null],
                ["Edition", book.edition],
                ["Pages", book.pageCount ? String(book.pageCount) : null],
                ["ISBN", book.isbn],
                ["Publisher", book.publisherName ?? "lembavelle."],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="eyebrow text-[10px]">{k}</dt>
                    <dd className="mt-1 text-charcoal">{v}</dd>
                  </div>
                ))}
            </dl>
          </section>

          {author && (
            <section className="mt-12 flex flex-col gap-6 border hairline bg-white p-6 sm:flex-row sm:items-center sm:p-8">
              <AuthorAvatar name={author.displayName} photoUrl={author.photoUrl} size={88} />
              <div className="flex-1">
                <p className="eyebrow">About the author</p>
                <p className="mt-1 font-display text-2xl text-forest">{author.displayName}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {truncate(author.introduction || plainText(author.biography ?? ""), 220)}
                </p>
              </div>
              <ButtonLink href={`/authors/${author.slug}`} variant="secondary">
                View profile
              </ButtonLink>
            </section>
          )}

          <section id="reviews" className="mt-14 scroll-mt-28">
            <h2 className="mb-6 text-3xl text-forest">Reader reviews</h2>
            {ownsBook && user && <ReviewForm bookId={book.id} existing={myReview ? { rating: myReview.rating, title: myReview.title, body: myReview.body } : undefined} />}
            {!ownsBook && (
              <p className="mb-6 text-sm text-ink-soft">Only readers who have purchased this book can leave a review.</p>
            )}
            {reviews.length ? (
              <ul className="mt-8 divide-y divide-forest/10 border-t hairline">
                {reviews.map((r) => (
                  <li key={r.id} className="py-6">
                    <div className="flex flex-wrap items-center gap-3">
                      <Stars value={r.rating} />
                      {r.title && <p className="font-medium text-charcoal">{r.title}</p>}
                    </div>
                    <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{r.body}</p>
                    <p className="mt-3 flex items-center gap-2 text-xs text-sage-dark">
                      {r.name.split(" ")[0]} · {formatDate(r.createdAt)}
                      {r.verified && <Badge tone="sage">Verified purchase</Badge>}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">No reviews yet.</p>
            )}
          </section>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-24">
          <SectionHeading eyebrow="You may also enjoy" title="Related books" />
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
            {related.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
