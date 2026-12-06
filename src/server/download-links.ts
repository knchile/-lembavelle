import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { signPayload, verifyPayload } from "@/lib/crypto";
import { env } from "@/lib/env";
import { renderEmail, sendEmail } from "./email";

/**
 * Emailed download links.
 *
 * A buyer gets a personal link per purchased title in their receipt, so they
 * can download without creating an account. The link carries only a signed
 * reference to their library entry; every use re-checks the entry on the
 * server (not revoked, downloads still allowed, under the cap) and counts
 * the download. A forwarded link can therefore be used at most
 * LINK_MAX_DOWNLOADS times in total, and only until it expires.
 */
export const LINK_TTL_DAYS = 7;
export const LINK_MAX_DOWNLOADS = 3;

type LinkToken = { p: "dl"; e: string };

export function createDownloadToken(entryId: string) {
  return signPayload({ p: "dl", e: entryId } satisfies LinkToken, LINK_TTL_DAYS * 86400);
}

export function downloadLinkUrl(entryId: string) {
  return `${env.appUrl}/download/${createDownloadToken(entryId)}`;
}

const UUID = /^[0-9a-f-]{36}$/;

/** Returns the entry id and whether the link has expired, or null for a forged/garbled token. */
export function readDownloadToken(token: string): { entryId: string; expired: boolean } | null {
  const data = verifyPayload<LinkToken>(token, { allowExpired: true });
  if (!data || data.p !== "dl" || typeof data.e !== "string" || !UUID.test(data.e)) return null;
  return { entryId: data.e, expired: data.exp < Math.floor(Date.now() / 1000) };
}

/** Loads a library entry with its book and the formats it can be downloaded in. */
export async function getDownloadEntry(entryId: string) {
  const [row] = await db
    .select({
      entryId: schema.readerLibraries.id,
      email: schema.readerLibraries.email,
      revokedAt: schema.readerLibraries.revokedAt,
      linkDownloadCount: schema.readerLibraries.linkDownloadCount,
      linkSentAt: schema.readerLibraries.linkSentAt,
      bookId: schema.books.id,
      title: schema.books.title,
      authorName: schema.books.authorName,
      coverUrl: schema.books.coverUrl,
      allowDownload: schema.books.allowDownload,
    })
    .from(schema.readerLibraries)
    .innerJoin(schema.books, eq(schema.books.id, schema.readerLibraries.bookId))
    .where(eq(schema.readerLibraries.id, entryId));
  if (!row) return null;
  const files = await db
    .select({ kind: schema.bookFiles.kind, storageKey: schema.bookFiles.storageKey, mimeType: schema.bookFiles.mimeType })
    .from(schema.bookFiles)
    .where(and(eq(schema.bookFiles.bookId, row.bookId), eq(schema.bookFiles.pending, false)));
  const downloadable = files.filter((f) => f.kind === "pdf" || f.kind === "epub");
  return { ...row, files: downloadable };
}

/** Atomically counts one link download; false when the cap is reached or the entry was revoked. */
export async function consumeLinkDownload(entryId: string) {
  const [row] = await db
    .update(schema.readerLibraries)
    .set({
      linkDownloadCount: sql`${schema.readerLibraries.linkDownloadCount} + 1`,
      lastDownloadAt: new Date(),
    })
    .where(
      and(
        eq(schema.readerLibraries.id, entryId),
        isNull(schema.readerLibraries.revokedAt),
        sql`${schema.readerLibraries.linkDownloadCount} < ${LINK_MAX_DOWNLOADS}`,
      ),
    )
    .returning({ count: schema.readerLibraries.linkDownloadCount });
  return row ? row.count : null;
}

/**
 * Records that a fresh link is being sent. Returns false if one was sent in
 * the last 10 minutes, so the re-send button cannot be used to flood an inbox.
 */
export async function claimLinkResend(entryId: string) {
  const [row] = await db
    .update(schema.readerLibraries)
    .set({ linkSentAt: new Date() })
    .where(
      and(
        eq(schema.readerLibraries.id, entryId),
        isNull(schema.readerLibraries.revokedAt),
        sql`(${schema.readerLibraries.linkSentAt} IS NULL OR ${schema.readerLibraries.linkSentAt} < now() - interval '10 minutes')`,
      ),
    )
    .returning({ id: schema.readerLibraries.id });
  return Boolean(row);
}

/** Emails a buyer fresh download links for one or more library entries. */
export async function sendDownloadLinksEmail(opts: {
  to: string;
  name?: string | null;
  entries: { entryId: string; title: string }[];
}) {
  if (opts.entries.length === 0) return { delivered: false };
  const first = opts.name?.trim().split(/\s+/)[0];
  return sendEmail({
    to: opts.to,
    subject:
      opts.entries.length === 1
        ? `Your download link — ${opts.entries[0].title}`
        : "Your lembavelle. download links",
    html: renderEmail({
      heading: first ? `Here you go, ${first}.` : "Here are your books.",
      paragraphs: ["Tap a button below to download your book."],
      links: opts.entries.map((e) => ({ label: `Download "${e.title}"`, href: downloadLinkUrl(e.entryId) })),
      note: linkNote(),
      cta: { label: "Open my library", href: `${env.appUrl}/library` },
    }),
  });
}

export function linkNote() {
  return `These links are personal to you. Each one works for ${LINK_TTL_DAYS} days and for up to ${LINK_MAX_DOWNLOADS} downloads. Please don't forward them — after that, you can always read and download your books by signing in with this email address.`;
}
