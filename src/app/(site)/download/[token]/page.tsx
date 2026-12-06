import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { BookCover } from "@/components/books/book-cover";
import { ActionForm } from "@/components/forms/action-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { resendDownloadLinkAction } from "@/actions/download";
import { LINK_MAX_DOWNLOADS, getDownloadEntry, readDownloadToken } from "@/server/download-links";

// The token is a credential: keep it out of search engines and Referer headers.
export const metadata: Metadata = {
  title: "Download your book",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  expired: "This download link has expired.",
  limit: `This link has been used ${LINK_MAX_DOWNLOADS} times, which is its limit.`,
  revoked: "This purchase is no longer available.",
  disabled: "The author has made this book available for online reading only.",
  missing: "The book file isn't available right now. Please try again later or contact us.",
};

export default async function DownloadPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const [{ token }, { e }] = await Promise.all([params, searchParams]);
  const link = readDownloadToken(token);
  if (!link) notFound();
  const entry = await getDownloadEntry(link.entryId);
  if (!entry) notFound();

  const remaining = Math.max(0, LINK_MAX_DOWNLOADS - entry.linkDownloadCount);
  const revoked = Boolean(entry.revokedAt);
  const canDownload = !link.expired && !revoked && entry.allowDownload && remaining > 0 && entry.files.length > 0;
  const problem =
    (e && ERRORS[e]) ??
    (revoked
      ? ERRORS.revoked
      : link.expired
        ? ERRORS.expired
        : !entry.allowDownload
          ? ERRORS.disabled
          : remaining === 0
            ? ERRORS.limit
            : entry.files.length === 0
              ? ERRORS.missing
              : null);

  return (
    <div className="container-page max-w-2xl py-12 md:py-16">
      <p className="eyebrow mb-2">Your purchase</p>
      <h1 className="mb-8 text-4xl text-forest md:text-5xl">Download your book</h1>
      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="w-36 shrink-0">
          <BookCover title={entry.title} author={entry.authorName} coverUrl={entry.coverUrl} sizes="144px" />
        </div>
        <div className="flex-1">
          <h2 className="text-2xl text-forest">{entry.title}</h2>
          <p className="mb-5 text-sm text-ink-soft">{entry.authorName}</p>

          {problem && <Alert tone={canDownload ? "error" : "warning"} className="mb-5">{problem}</Alert>}

          {canDownload && (
            <>
              <div className="flex flex-wrap gap-3">
                {entry.files.map((f) => (
                  <form key={f.kind} action={`/api/download/${token}`} method="post">
                    <input type="hidden" name="format" value={f.kind} />
                    <Button type="submit">
                      <Download size={16} /> Download {f.kind.toUpperCase()}
                    </Button>
                  </form>
                ))}
              </div>
              <p className="mt-4 text-sm text-ink-soft">
                {remaining} of {LINK_MAX_DOWNLOADS} downloads left on this link. Save the file somewhere safe once it&apos;s downloaded.
              </p>
            </>
          )}

          {!canDownload && !revoked && link.expired && remaining > 0 && entry.allowDownload && (
            <ActionForm action={resendDownloadLinkAction} className="mt-2">
              <input type="hidden" name="token" value={token} />
              <p className="mb-3 text-sm text-ink-soft">
                We can email a new link to the address you used when you bought this book.
              </p>
              <Button type="submit">Email me a new link</Button>
            </ActionForm>
          )}

          {!revoked && (
            <div className="mt-8 border-t hairline pt-5 text-sm text-ink-soft">
              <p className="mb-3">
                You can always read this book online, and download it again, by signing in or creating an account with
                the email address you bought it with.
              </p>
              <ButtonLink href="/library" variant="secondary" size="sm">
                Open my library
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
