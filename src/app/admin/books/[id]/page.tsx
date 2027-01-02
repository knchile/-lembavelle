import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAdminRole } from "@/server/auth";
import {
  adminEditBookAction,
  adminSetBookCoverAction,
  adminSubmitForAuthorAction,
  approveBookAction,
  approvePendingChangesAction,
  rejectBookAction,
  rejectPendingChangesAction,
  removeBookContentAction,
  republishBookAction,
  sendLaunchKitAction,
  startReviewAction,
  toggleBookFlagAction,
  unpublishBookAction,
} from "@/actions/admin";
import { PhoneLinks } from "@/components/admin/phone-links";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { BookCover } from "@/components/books/book-cover";
import { ButtonLink } from "@/components/ui/button";
import { approveAudiobookAction } from "@/actions/audio";
import { AudioManager } from "@/components/audio/audio-manager";
import { audioTracks } from "@/server/audio";
import { BookFileUpload, ImageUpload } from "@/components/forms/uploads";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Alert, Badge, Card, StatusBadge } from "@/components/ui/misc";
import { formatMoney, minorToDecimalString } from "@/lib/money";
import { formatDateTime, truncate } from "@/lib/utils";
import { requireStaff } from "../../guard";

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  subtitle: "Subtitle",
  description: "Description",
  authorName: "Author name",
  coverUrl: "Cover image",
  categoryId: "Category",
  genre: "Genre",
  language: "Language",
  isbn: "ISBN",
  publicationDate: "Publication date",
  edition: "Edition",
  publisherName: "Publisher",
  pageCount: "Pages",
  keywords: "Keywords",
};

function show(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.join(", ");
  return truncate(String(v), 400);
}

export default async function AdminBookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const user = await requireStaff();
  const admin = isAdminRole(user.role);
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db
    .select({ book: schema.books, author: schema.users, profile: schema.authorProfiles, category: schema.bookCategories })
    .from(schema.books)
    .innerJoin(schema.users, eq(schema.users.id, schema.books.authorId))
    .leftJoin(schema.authorProfiles, eq(schema.authorProfiles.userId, schema.books.authorId))
    .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, schema.books.categoryId))
    .where(eq(schema.books.id, id));
  if (!row) notFound();
  const { book, author, profile, category } = row;
  const [files, categories, tracks] = await Promise.all([
    db.select().from(schema.bookFiles).where(eq(schema.bookFiles.bookId, id)),
    db.select().from(schema.bookCategories).orderBy(asc(schema.bookCategories.name)),
    audioTracks(id),
  ]);
  const waitingTracks = tracks.filter((t) => !t.approved).length;
  const inReview = book.status === "submitted" || book.status === "under_review";
  const pending = book.pendingChanges;
  const pendingFields = pending ? Object.keys(pending).filter((k) => !k.startsWith("file_")) : [];
  const pendingFiles = files.filter((f) => f.pending);
  const fileFor = (kind: "epub" | "pdf" | "sample") => {
    const f = files.find((x) => x.kind === kind && x.pending) ?? files.find((x) => x.kind === kind);
    return f ? { id: f.id, name: f.originalName, size: f.sizeBytes, pending: f.pending } : null;
  };
  const hasManuscript = files.some((f) => (f.kind === "pdf" || f.kind === "epub") && !f.pending);
  const canPublish = inReview || book.status === "approved" || book.status === "unpublished";
  const canSubmitForAuthor = admin && (book.status === "draft" || book.status === "rejected");
  const checklist = [
    { label: "Category chosen", ok: Boolean(book.categoryId), required: true, fix: "choose one under Edit book" },
    { label: "PDF or EPUB uploaded", ok: hasManuscript, required: true, fix: "upload under Manuscript files" },
    { label: "Real cover uploaded", ok: Boolean(book.coverUrl), required: false, fix: "a placeholder cover will show" },
    { label: "Price set", ok: (book.promoPriceMinor ?? book.priceMinor) > 0, required: false, fix: "the book will be free" },
    { label: "Description added", ok: book.description.trim().length >= 80, required: false, fix: "short or missing" },
  ];
  const blocking = checklist.some((c) => c.required && !c.ok);
  const checklistItems = (
    <ul className="mb-5 grid gap-1.5 text-sm sm:grid-cols-2">
      {checklist.map((c) => (
        <li key={c.label} className="flex items-start gap-2">
          <span aria-hidden className={c.ok ? "text-success" : c.required ? "text-danger" : "text-warning"}>{c.ok ? "✓" : c.required ? "✗" : "!"}</span>
          <span className={c.ok ? "" : c.required ? "text-danger" : "text-ink-soft"}>
            {c.label}
            {!c.ok && <span className="text-ink-soft"> — {c.fix}</span>}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title={book.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={book.status} /> by {book.authorName} · {author.email}
            {author.phone && <PhoneLinks phone={author.phone} country={author.country} />}
            {author.status === "suspended" && <Badge tone="danger">author suspended</Badge>}
          </span>
        }
        actions={
          <>
            <ButtonLink href={`/books/${book.slug}`} variant="secondary" size="sm">
              View page
            </ButtonLink>
            {admin && (
              <ButtonLink href={`/admin/users/${author.id}`} variant="secondary" size="sm">
                Author account
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="grid gap-10 xl:grid-cols-[220px_1fr]">
        <div className="mx-auto w-full max-w-[220px]">
          <BookCover title={book.title} author={book.authorName} coverUrl={book.coverUrl} sizes="220px" />
          {admin && (
            <ActionForm action={adminSetBookCoverAction} className="mt-4 space-y-3 border hairline bg-white p-4">
              <input type="hidden" name="bookId" value={book.id} />
              <p className="text-sm font-medium text-forest">{book.coverUrl ? "Replace cover" : "Upload the real cover"}</p>
              {!book.coverUrl && <p className="text-xs text-ink-soft">The image above is a placeholder until a cover is saved.</p>}
              <ImageUpload key={book.coverUrl ?? "none"} name="coverUrl" purpose="cover" label="Choose image" stacked />
              <SubmitButton size="sm" pendingLabel="Saving…">Save cover</SubmitButton>
            </ActionForm>
          )}
          <dl className="mt-6 space-y-3 text-sm">
            <div><dt className="eyebrow text-[10px]">eBook price</dt><dd>{formatMoney(book.promoPriceMinor ?? book.priceMinor, book.currency)}{book.promoPriceMinor !== null && <span className="ml-2 text-xs text-ink-soft line-through">{formatMoney(book.priceMinor, book.currency)}</span>}</dd></div>
            {book.physicalAvailable && <div><dt className="eyebrow text-[10px]">Print</dt><dd>{formatMoney(book.physicalPriceMinor ?? 0, book.currency)} · {book.stockQuantity} in stock</dd></div>}
            <div><dt className="eyebrow text-[10px]">Category</dt><dd>{category?.name ?? "—"}</dd></div>
            <div><dt className="eyebrow text-[10px]">Language</dt><dd>{book.language}</dd></div>
            <div><dt className="eyebrow text-[10px]">ISBN</dt><dd>{book.isbn ?? "—"}</dd></div>
            <div><dt className="eyebrow text-[10px]">Sales</dt><dd>{book.salesCount}</dd></div>
            <div><dt className="eyebrow text-[10px]">Submitted</dt><dd>{book.submittedAt ? formatDateTime(book.submittedAt) : "—"}</dd></div>
            <div><dt className="eyebrow text-[10px]">Published</dt><dd>{book.publishedAt ? formatDateTime(book.publishedAt) : "—"}</dd></div>
            <div><dt className="eyebrow text-[10px]">Downloads</dt><dd>{book.allowDownload ? "Allowed" : "Online reading only"}</dd></div>
            {profile && <div><dt className="eyebrow text-[10px]">Author profile</dt><dd><Link className="text-forest underline" href={`/authors/${profile.slug}`}>{profile.displayName}</Link></dd></div>}
          </dl>
        </div>

        <div className="min-w-0 space-y-8">
          {canSubmitForAuthor && (
            <Card className="border-2 border-forest/60 p-6">
              <h2 className="mb-1 text-2xl text-forest">Author needs help?</h2>
              <p className="mb-4 text-sm text-ink-soft">
                {book.status === "rejected" ? "This book was rejected and hasn't been resubmitted." : "The author hasn't submitted this draft yet."} If they can&apos;t,
                add anything missing below and submit it for them. You can then review and publish it here.
              </p>
              {checklistItems}
              <ActionForm action={adminSubmitForAuthorAction}>
                <div className="space-y-4">
                  <input type="hidden" name="bookId" value={book.id} />
                  <Field label="How did the author agree?" htmlFor="consent" required>
                    <Input
                      id="consent"
                      name="consent"
                      required
                      minLength={5}
                      maxLength={500}
                      placeholder="e.g. WhatsApp message, 31 Dec"
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="agreed" required className="mt-0.5 size-4 accent-forest" />
                    The author has agreed to publish this book with these files, price and download setting.
                  </label>
                  <SubmitButton disabled={blocking} pendingLabel="Submitting…">
                    Submit for the author
                  </SubmitButton>
                  {blocking && <p className="text-sm text-danger">Fix the items marked ✗ first (use Edit book and Manuscript files below).</p>}
                </div>
              </ActionForm>
            </Card>
          )}
          {canPublish && (
            <Card className="border-2 border-forest/60 p-6">
              <h2 className="mb-1 text-2xl text-forest">Ready to go live?</h2>
              <p className="mb-4 text-sm text-ink-soft">
                Once you&apos;ve reviewed this book, publish it here. It appears in the store for sale straight away and the author is notified.
              </p>
              {checklistItems}
              <ActionForm action={inReview ? approveBookAction : republishBookAction}>
                <input type="hidden" name="bookId" value={book.id} />
                {inReview && <input type="hidden" name="note" value={book.adminNotes ?? ""} />}
                <SubmitButton
                  name="publish"
                  value="1"
                  disabled={blocking}
                  pendingLabel="Publishing…"
                  confirm={`Publish "${book.title}" now? It will be on sale in the store immediately.`}
                >
                  Publish now
                </SubmitButton>
                {blocking && <p className="mt-2 text-sm text-danger">Fix the items marked ✗ first (use Edit book and Manuscript files below).</p>}
              </ActionForm>
            </Card>
          )}
          {book.status === "published" && (
            <Card className="p-6">
              <h2 className="mb-1 text-2xl text-forest">Launch posters</h2>
              <p className="mb-4 text-sm text-ink-soft">
                {book.launchKitSentAt
                  ? `Emailed to the author and to you on ${formatDateTime(book.launchKitSentAt)}.`
                  : "Not emailed yet. Books published from now on get them automatically."}{" "}
                Posters use the book&apos;s current cover, title, price and description.
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
                <a className="text-forest underline" href={`/api/posters/${book.id}/feed.png`}>Square post (PNG)</a>
                <a className="text-forest underline" href={`/api/posters/${book.id}/story.png`}>Story (PNG)</a>
                <a className="text-forest underline" href={`/api/posters/${book.id}/posters.pdf`}>Both (PDF)</a>
              </div>
              <ActionForm action={sendLaunchKitAction} className="mt-4">
                <input type="hidden" name="bookId" value={book.id} />
                <SubmitButton
                  variant="secondary"
                  pendingLabel="Sending…"
                  confirm={`Email the launch posters for "${book.title}" to the author and to the site contact address?`}
                >
                  {book.launchKitSentAt ? "Email posters again" : "Email posters to author"}
                </SubmitButton>
              </ActionForm>
            </Card>
          )}
          {created && (
            <Alert tone="success">
              Book created for {author.fullName}. Upload the cover (under the placeholder on the left) and the PDF below, add the description and check the category under Edit book,
              then use Approve &amp; publish.
            </Alert>
          )}
          {!book.categoryId && (
            <Alert tone={book.status === "published" ? "error" : "warning"}>
              {book.status === "published"
                ? "This live book has no category, so readers browsing categories can't find it. Choose one under Edit book below."
                : "No category yet. Choose one under Edit book below — the book can't go live without it."}
            </Alert>
          )}
          {book.rejectionReason && (
            <Alert tone="warning">Last editorial note to author: {book.rejectionReason}</Alert>
          )}

          <Card className="p-6">
            <h2 className="mb-4 text-2xl text-forest">Manuscript files</h2>
            {files.length ? (
              <ul className="divide-y divide-forest/10 text-sm">
                {files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      <Badge tone={f.pending ? "warning" : "neutral"}>{f.kind}{f.pending ? " · replacement" : ""}</Badge>{" "}
                      {f.originalName} <span className="text-ink-soft">({(f.sizeBytes / 1_048_576).toFixed(1)} MB)</span>
                    </span>
                    <a className="text-forest underline" href={`/api/books/${book.id}/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                      Open securely
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">No files uploaded.</p>
            )}
            <p className="mt-3 text-xs text-ink-soft">Links are short-lived and every staff access is recorded in the audit log.</p>
            {admin && (
              <div className="mt-6 grid gap-3 border-t hairline pt-6">
                <p className="text-sm text-ink-soft">
                  Upload or replace files on the author&apos;s behalf. Replacements for a live book wait under &ldquo;Pending edits&rdquo; until approved.
                </p>
                <div>
                  <p className="eyebrow mb-1.5">PDF edition</p>
                  <BookFileUpload bookId={book.id} kind="pdf" accept=".pdf,application/pdf" existing={fileFor("pdf")} />
                </div>
                <div>
                  <p className="eyebrow mb-1.5">EPUB edition (optional)</p>
                  <BookFileUpload bookId={book.id} kind="epub" accept=".epub,application/epub+zip" existing={fileFor("epub")} />
                </div>
                <div>
                  <p className="eyebrow mb-1.5">Free sample (optional, max 20 MB)</p>
                  <BookFileUpload bookId={book.id} kind="sample" accept=".epub,.pdf,application/epub+zip,application/pdf" existing={fileFor("sample")} />
                </div>
              </div>
            )}
          </Card>

          {admin && (
            <Card className="p-6">
              <h2 className="mb-1 text-2xl text-forest">Audiobook</h2>
              <p className="mb-5 text-sm text-ink-soft">
                Included with the eBook for everyone who buys it. New chapters stay hidden from readers until you approve them here; approving the book does not approve its audio.
              </p>
              {tracks.length > 0 && (
                <ActionForm action={approveAudiobookAction} className="mb-5">
                  <input type="hidden" name="bookId" value={book.id} />
                  {waitingTracks > 0 && (
                    <SubmitButton pendingLabel="Approving…" confirm="Have you listened to the chapters? Buyers can hear them straight away.">
                      Approve {waitingTracks} {waitingTracks === 1 ? "chapter" : "chapters"}
                    </SubmitButton>
                  )}
                </ActionForm>
              )}
              <AudioManager
                bookId={book.id}
                canEditLive
                tracks={tracks.map((t) => ({ id: t.id, position: t.position, title: t.title, durationSeconds: t.durationSeconds, isSample: t.isSample, approved: t.approved }))}
              />
            </Card>
          )}

          {inReview && (
            <Card className="p-6">
              <h2 className="mb-1 text-2xl text-forest">Editorial decision</h2>
              <p className="mb-5 text-sm text-ink-soft">Check the manuscript, cover, metadata and pricing against the publishing guidelines.</p>
              {(!hasManuscript || !book.categoryId) && (
                <Alert tone="warning" className="mb-5">
                  Before this can be published:{!book.categoryId && " choose a category"}
                  {!book.categoryId && !hasManuscript && " and"}
                  {!hasManuscript && " upload a PDF or EPUB"}.
                </Alert>
              )}
              {book.status === "submitted" && (
                <form action={startReviewAction} className="mb-5">
                  <input type="hidden" name="bookId" value={book.id} />
                  <SubmitButton variant="secondary" size="sm">Mark as under review</SubmitButton>
                </form>
              )}
              <div className="grid gap-6 lg:grid-cols-2">
                <ActionForm action={approveBookAction} className="space-y-3">
                  <input type="hidden" name="bookId" value={book.id} />
                  <Field label="Internal note (optional)" htmlFor="note">
                    <Textarea id="note" name="note" rows={3} defaultValue={book.adminNotes ?? ""} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton name="publish" value="1">Approve & publish</SubmitButton>
                    <SubmitButton name="publish" value="0" variant="secondary">Approve only</SubmitButton>
                  </div>
                </ActionForm>
                <ActionForm action={rejectBookAction} className="space-y-3">
                  <input type="hidden" name="bookId" value={book.id} />
                  <Field label="Reason sent to the author" htmlFor="reason" required>
                    <Textarea id="reason" name="reason" rows={3} required minLength={10} placeholder="What needs to change before this can be approved?" />
                  </Field>
                  <SubmitButton variant="danger" confirm="Reject this submission and notify the author?">Reject</SubmitButton>
                </ActionForm>
              </div>
            </Card>
          )}

          {pending && (
            <Card className="border-warning/40 p-6">
              <h2 className="mb-1 text-2xl text-forest">Pending edits to a live book</h2>
              <p className="mb-5 text-sm text-ink-soft">Submitted {book.pendingChangesAt ? formatDateTime(book.pendingChangesAt) : ""}. The live version stays unchanged until approved.</p>
              {pendingFields.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead><tr className="text-[11px] uppercase tracking-wider text-ink-soft"><th className="py-2 pr-4">Field</th><th className="py-2 pr-4">Live</th><th className="py-2">Proposed</th></tr></thead>
                    <tbody>
                      {pendingFields.map((k) => (
                        <tr key={k} className="border-t border-forest/10 align-top">
                          <td className="py-2 pr-4 font-medium">{FIELD_LABELS[k] ?? k}</td>
                          <td className="py-2 pr-4 text-ink-soft">{k === "categoryId" ? category?.name ?? "—" : show((book as Record<string, unknown>)[k])}</td>
                          <td className="py-2">{k === "categoryId" ? categories.find((c) => c.id === pending[k])?.name ?? "—" : show(pending[k])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {pendingFiles.length > 0 && <p className="mt-4 text-sm">Replacement files: {pendingFiles.map((f) => `${f.kind} (${f.originalName})`).join(", ")}</p>}
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <ActionForm action={approvePendingChangesAction}>
                  <input type="hidden" name="bookId" value={book.id} />
                  <SubmitButton>Approve & apply edits</SubmitButton>
                </ActionForm>
                <ActionForm action={rejectPendingChangesAction} className="space-y-3">
                  <input type="hidden" name="bookId" value={book.id} />
                  <Field label="Reason (sent to author)" htmlFor="pc-reason">
                    <Input id="pc-reason" name="reason" />
                  </Field>
                  <SubmitButton variant="danger" confirm="Discard these edits?">Reject edits</SubmitButton>
                </ActionForm>
              </div>
            </Card>
          )}

          {admin && (
            <Card className="p-6">
              <h2 className="mb-4 text-2xl text-forest">Storefront</h2>
              <div className="flex flex-wrap gap-2">
                {(["isFeatured", "isBestseller"] as const).map((flag) => (
                  <form key={flag} action={toggleBookFlagAction}>
                    <input type="hidden" name="bookId" value={book.id} />
                    <input type="hidden" name="flag" value={flag} />
                    <SubmitButton variant={book[flag] ? "primary" : "secondary"} size="sm">
                      {flag === "isFeatured" ? (book.isFeatured ? "★ Featured — remove" : "Feature on homepage") : book.isBestseller ? "★ Bestseller — remove" : "Mark as bestseller"}
                    </SubmitButton>
                  </form>
                ))}
                {(book.status === "unpublished" || book.status === "approved") && (
                  <ActionForm action={republishBookAction}>
                    <input type="hidden" name="bookId" value={book.id} />
                    <SubmitButton size="sm" confirm="Publish this book to the store?">Publish</SubmitButton>
                  </ActionForm>
                )}
              </div>
              {book.status === "published" && (
                <ActionForm action={unpublishBookAction} className="mt-6 space-y-3">
                  <input type="hidden" name="bookId" value={book.id} />
                  <Field label="Unpublish — reason (sent to author)" htmlFor="un-reason">
                    <Input id="un-reason" name="reason" required minLength={5} />
                  </Field>
                  <SubmitButton variant="secondary" confirm="Unpublish this book? Existing buyers keep access.">Unpublish</SubmitButton>
                </ActionForm>
              )}
              {user.role === "super_admin" && (
                <ActionForm action={removeBookContentAction} className="mt-6 space-y-3 border-t hairline pt-6">
                  <input type="hidden" name="bookId" value={book.id} />
                  <p className="text-sm text-danger">Remove content: unpublishes and revokes access for all buyers. Use only for illegal or infringing content.</p>
                  <Field label="Detailed reason" htmlFor="rm-reason">
                    <Input id="rm-reason" name="reason" required minLength={10} />
                  </Field>
                  <SubmitButton variant="danger" confirm="This revokes every buyer's access. Continue?">Remove content</SubmitButton>
                </ActionForm>
              )}
            </Card>
          )}

          {admin && (
            <Card className="p-6">
              <h2 className="mb-1 text-2xl text-forest">Edit book</h2>
              <p className="mb-5 text-sm text-ink-soft">Corrections made here apply immediately and are logged.</p>
              <ActionForm action={adminEditBookAction} className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="bookId" value={book.id} />
                <Field label="Title" htmlFor="title"><Input id="title" name="title" defaultValue={book.title} required /></Field>
                <Field label="Subtitle" htmlFor="subtitle"><Input id="subtitle" name="subtitle" defaultValue={book.subtitle ?? ""} /></Field>
                <Field label="Author name" htmlFor="authorName"><Input id="authorName" name="authorName" defaultValue={book.authorName} required /></Field>
                <Field label="Genre" htmlFor="genre"><Input id="genre" name="genre" defaultValue={book.genre ?? ""} /></Field>
                <Field label="Publisher" htmlFor="publisherName" hint="Blank shows lembavelle."><Input id="publisherName" name="publisherName" maxLength={160} defaultValue={book.publisherName ?? ""} /></Field>
                <Field label="Category" htmlFor="categoryId" required>
                  <Select id="categoryId" name="categoryId" defaultValue={book.categoryId ?? ""} required>
                    <option value="" disabled>Choose a category…</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={`Price (${book.currency})`} htmlFor="price"><Input id="price" name="price" inputMode="decimal" defaultValue={minorToDecimalString(book.priceMinor)} required /></Field>
                  <Field label="Promo price" htmlFor="promoPrice"><Input id="promoPrice" name="promoPrice" inputMode="decimal" defaultValue={book.promoPriceMinor !== null ? minorToDecimalString(book.promoPriceMinor) : ""} /></Field>
                </div>
                <Field label="Description (Markdown)" htmlFor="description" className="sm:col-span-2"><Textarea id="description" name="description" rows={8} defaultValue={book.description} /></Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" name="allowDownload" defaultChecked={book.allowDownload} className="size-4 accent-forest" />
                  Buyers can also download the file (unticked = read online only, recommended against piracy)
                </label>
                <Field label="Internal admin notes" htmlFor="adminNotes" className="sm:col-span-2"><Textarea id="adminNotes" name="adminNotes" rows={3} defaultValue={book.adminNotes ?? ""} /></Field>
                <div className="sm:col-span-2"><SubmitButton>Save changes</SubmitButton></div>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
