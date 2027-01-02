import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import {
  deleteDraftAction,
  discardPendingChangesAction,
  publishApprovedBookAction,
  submitBookAction,
  unpublishOwnBookAction,
  withdrawSubmissionAction,
} from "@/actions/author";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { BookForm } from "@/components/books/book-form";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { AudioManager } from "@/components/audio/audio-manager";
import { audioTracks } from "@/server/audio";
import { BookFileUpload } from "@/components/forms/uploads";
import { Alert, StatusBadge } from "@/components/ui/misc";
import { ButtonLink, buttonClass } from "@/components/ui/button";

const STATUS_HELP: Record<string, string> = {
  draft: "Private draft. Complete the details, upload your manuscript and submit for review.",
  submitted: "Submitted — waiting for an editor. You can withdraw the submission to make changes.",
  under_review: "An editor is reviewing your book. We'll notify you of the outcome.",
  approved: "Approved! Publish it whenever you're ready for readers to buy it.",
  published: "Live in the bookstore.",
  rejected: "Not approved. Read the editor's note, make changes and resubmit.",
  unpublished: "Hidden from the bookstore. Existing buyers keep access. Resubmit to publish again.",
};

export default async function EditBookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser({ roles: ["author"] });
  const { id } = await params;
  const { saved } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [book] = await db.select().from(schema.books).where(and(eq(schema.books.id, id), eq(schema.books.authorId, user.id)));
  if (!book) notFound();
  const [categories, files, tracks] = await Promise.all([
    db.select({ id: schema.bookCategories.id, name: schema.bookCategories.name }).from(schema.bookCategories).orderBy(schema.bookCategories.sortOrder),
    db.select().from(schema.bookFiles).where(eq(schema.bookFiles.bookId, book.id)),
    audioTracks(book.id),
  ]);
  const fileFor = (kind: "epub" | "pdf" | "sample") => {
    const f = files.find((x) => x.kind === kind && x.pending) ?? files.find((x) => x.kind === kind);
    return f ? { id: f.id, name: f.originalName, size: f.sizeBytes, pending: f.pending } : null;
  };
  const inReview = book.status === "submitted" || book.status === "under_review";

  return (
    <>
      <PageHeader
        title={book.title}
        description={
          <span className="flex items-center gap-2">
            <StatusBadge status={book.status} /> {STATUS_HELP[book.status]}
          </span>
        }
        actions={
          <ButtonLink href={`/books/${book.slug}`} variant="secondary" size="sm" target="_blank">
            {book.status === "published" ? "View in store" : "Preview page"}
          </ButtonLink>
        }
      />
      {saved && <Alert tone="success" className="mb-6">Draft created. Now upload your manuscript and cover, then submit for review.</Alert>}
      {book.status === "rejected" && book.rejectionReason && (
        <Alert tone="error" className="mb-6">
          <strong>Editor&apos;s note:</strong> {book.rejectionReason}
        </Alert>
      )}
      {book.pendingChanges && (
        <Alert tone="warning" className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Changes to this live book are awaiting editorial approval ({Object.keys(book.pendingChanges).join(", ").replace(/_/g, " ")}).</span>
            <form action={discardPendingChangesAction}>
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton variant="link" size="sm">
                Discard changes
              </SubmitButton>
            </form>
          </div>
        </Alert>
      )}

      <section className="mb-10 grid gap-4 border hairline bg-white p-6 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <p className="font-display text-xl text-forest">Publishing</p>
          <p className="text-sm text-ink-soft">Every book is reviewed by our editors before it appears in the bookstore.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["draft", "rejected", "unpublished"].includes(book.status) && (
            <ActionForm action={submitBookAction} className="max-w-md">
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton pendingLabel="Submitting…">Submit for review</SubmitButton>
            </ActionForm>
          )}
          {book.status === "submitted" && (
            <form action={withdrawSubmissionAction}>
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton variant="secondary">Withdraw submission</SubmitButton>
            </form>
          )}
          {book.status === "approved" && (
            <ActionForm action={publishApprovedBookAction} className="max-w-md">
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton>Publish now</SubmitButton>
            </ActionForm>
          )}
          {book.status === "published" && (
            <form action={unpublishOwnBookAction}>
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton variant="secondary" confirm="Unpublish this book? It will be hidden from the store; existing buyers keep access.">
                Unpublish
              </SubmitButton>
            </form>
          )}
          {book.status === "draft" && !book.publishedAt && (
            <form action={deleteDraftAction}>
              <input type="hidden" name="bookId" value={book.id} />
              <SubmitButton variant="ghost" confirm="Delete this draft permanently?">
                Delete draft
              </SubmitButton>
            </form>
          )}
        </div>
      </section>

      {book.status === "published" && (
        <section className="mb-10 border hairline bg-white p-6">
          <p className="font-display text-xl text-forest">Share your book</p>
          <p className="mb-4 text-sm text-ink-soft">
            Ready-made posters for social media: a square post for Facebook and Instagram, and a tall story for WhatsApp Status and Instagram Stories.
            Post them with your book&apos;s link: <Link href={`/books/${book.slug}`} className="break-all underline">lembavelle.com/books/{book.slug}</Link>
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/posters/${book.id}/feed.png`} download className={buttonClass("secondary", "sm")}>Square post</a>
            <a href={`/api/posters/${book.id}/story.png`} download className={buttonClass("secondary", "sm")}>Story</a>
            <a href={`/api/posters/${book.id}/posters.pdf`} download className={buttonClass("secondary", "sm")}>Both as PDF</a>
          </div>
        </section>
      )}

      <section className="mb-12 space-y-4">
        <h2 className="text-2xl text-forest">Manuscript & preview</h2>
        <p className="text-sm text-ink-soft">
          A PDF is all you need to publish. If you also have an EPUB, add it too: its text adjusts to fit phone screens. Files are stored privately and are only ever delivered to buyers through time-limited links. Optionally add a short sample (a chapter) that anyone can preview.
        </p>
        <div className="grid gap-3">
          <div>
            <p className="eyebrow mb-1.5">PDF edition</p>
            <BookFileUpload bookId={book.id} kind="pdf" accept=".pdf,application/pdf" existing={fileFor("pdf")} disabled={inReview} />
          </div>
          <div>
            <p className="eyebrow mb-1.5">EPUB edition (optional)</p>
            <BookFileUpload bookId={book.id} kind="epub" accept=".epub,application/epub+zip" existing={fileFor("epub")} disabled={inReview} />
          </div>
          <div>
            <p className="eyebrow mb-1.5">Free sample (optional, EPUB or PDF, max 20 MB)</p>
            <BookFileUpload bookId={book.id} kind="sample" accept=".epub,.pdf,application/epub+zip,application/pdf" existing={fileFor("sample")} disabled={inReview} />
          </div>
        </div>
      </section>

      <section className="mb-12 space-y-4">
        <h2 className="text-2xl text-forest">Audiobook (optional)</h2>
        <p className="text-sm text-ink-soft">
          Readers who buy your book can also listen to it. Record it yourself, or use a narrator whose permission you have. Our team listens before chapters go live. Tick
          &ldquo;Free sample&rdquo; on one short chapter so visitors can hear it before they buy.
        </p>
        <AudioManager
          bookId={book.id}
          canEditLive={false}
          tracks={tracks.map((t) => ({ id: t.id, position: t.position, title: t.title, durationSeconds: t.durationSeconds, isSample: t.isSample, approved: t.approved }))}
        />
      </section>

      <BookForm
        categories={categories}
        locked={inReview}
        live={book.status === "published"}
        book={{ ...book, ...((book.pendingChanges ?? {}) as Partial<typeof book>), keywords: ((book.pendingChanges?.keywords as string[]) ?? book.keywords) }}
      />
      <p className="mt-6 text-xs text-ink-soft">
        Need help? <Link href="/contact?topic=author_support" className="underline">Contact author support</Link>.
      </p>
    </>
  );
}
