import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Download, Headphones } from "lucide-react";
import { requireUser } from "@/server/auth";
import { booksWithAudio } from "@/server/audio";
import { getLibrary } from "@/server/library";
import { getSetting } from "@/server/settings";
import { BookCover } from "@/components/books/book-cover";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/misc";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "My library", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser({ next: "/library" });
  const [books, limit, { denied }, withAudio] = await Promise.all([getLibrary(user), getSetting("download_limit"), searchParams, booksWithAudio()]);
  const continueReading = books.find((b) => b.percent && b.percent > 0 && b.percent < 100);
  return (
    <div className="container-page py-12 md:py-16">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b hairline pb-6">
        <div>
          <p className="eyebrow mb-2">Your shelf</p>
          <h1 className="text-5xl text-forest">My library</h1>
        </div>
        <Link href="/account/orders" className="text-sm text-forest underline-offset-4 hover:underline">
          Purchase history →
        </Link>
      </div>
      {denied && <Alert tone="error" className="mb-6">That book isn&apos;t in your library.</Alert>}
      {!user.emailVerifiedAt && (
        <Alert tone="warning" className="mb-6">
          Verify your email address to see books you bought as a guest with {user.email}. <Link href="/verify-email?pending=1" className="underline">Resend link</Link>
        </Alert>
      )}
      {continueReading && (
        <section className="mb-12 grid gap-6 bg-forest p-6 text-ivory sm:grid-cols-[96px_1fr_auto] sm:items-center sm:p-8">
          <BookCover title={continueReading.title} author={continueReading.authorName} coverUrl={continueReading.coverUrl} sizes="96px" className="w-24" />
          <div>
            <p className="eyebrow text-sage">Continue reading</p>
            <p className="mt-1 font-display text-3xl">{continueReading.title}</p>
            <div className="mt-3 h-1 max-w-sm bg-ivory/20">
              <div className="h-1 bg-ivory" style={{ width: `${continueReading.percent}%` }} />
            </div>
            <p className="mt-1 text-xs text-ivory/70">{continueReading.percent}% complete</p>
          </div>
          <ButtonLink href={`/read/${continueReading.bookId}`} variant="light">
            Resume
          </ButtonLink>
        </section>
      )}
      {books.length ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-5">
          {books.map((b) => (
            <article key={b.entryId} className="flex flex-col">
              <Link href={`/read/${b.bookId}`} className="block transition-transform hover:-translate-y-1">
                <BookCover title={b.title} author={b.authorName} coverUrl={b.coverUrl} />
              </Link>
              <p className="mt-3 font-display text-lg leading-snug">{b.title}</p>
              <p className="text-xs text-ink-soft">{b.authorName}</p>
              <div className="mt-2 h-0.5 bg-cream">
                <div className="h-0.5 bg-forest" style={{ width: `${b.percent ?? 0}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-sage-dark">
                {b.percent ? `${b.percent}% read` : "Not started"} · bought {formatDate(b.purchasedAt, { day: "numeric", month: "short", year: "numeric" })}
              </p>
              {withAudio.has(b.bookId) && (
                <ButtonLink href={`/listen/${b.bookId}`} size="sm" variant="secondary" className="mt-3">
                  <Headphones size={14} /> Listen
                </ButtonLink>
              )}
              <div className="mt-3 flex gap-2">
                <ButtonLink href={`/read/${b.bookId}`} size="sm" className="flex-1">
                  <BookOpen size={14} /> Read
                </ButtonLink>
                {b.allowDownload && (
                  <form action={`/api/library/${b.bookId}/download`} method="post">
                    <button
                      className="inline-flex h-9 w-9 items-center justify-center border border-forest/30 text-forest hover:bg-forest hover:text-ivory disabled:opacity-40"
                      title={`Download (${b.downloadCount}/${limit} used)`}
                      aria-label="Download"
                      disabled={b.downloadCount >= limit}
                    >
                      <Download size={14} />
                    </button>
                  </form>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="Your library is empty." body="Books you buy appear here instantly once payment is confirmed." action={<ButtonLink href="/discover">Discover books</ButtonLink>} />
      )}
    </div>
  );
}
