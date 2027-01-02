import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getEntitlement } from "@/server/library";
import { isStaffRole, type SessionUser } from "@/server/auth";

/**
 * Preview deployments share the production database, which only gains the
 * audio table when production is deployed. Until then, behave as "no audio"
 * instead of breaking book pages.
 */
export function emptyIfNotMigrated(e: unknown): [] {
  const err = e as { code?: string; cause?: { code?: string } };
  if ((err.code ?? err.cause?.code) === "42P01") return [];
  throw e;
}

/** All chapters of a book, in order. */
export async function audioTracks(bookId: string) {
  return db
    .select()
    .from(schema.bookAudioTracks)
    .where(eq(schema.bookAudioTracks.bookId, bookId))
    .orderBy(asc(schema.bookAudioTracks.position), asc(schema.bookAudioTracks.createdAt))
    .catch(emptyIfNotMigrated);
}

/** Chapters readers may have. */
export async function approvedAudioTracks(bookId: string) {
  return (await audioTracks(bookId)).filter((t) => t.approved);
}

/** Ids of the books that have an approved audiobook. */
export async function booksWithAudio(): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ bookId: schema.bookAudioTracks.bookId })
    .from(schema.bookAudioTracks)
    .where(eq(schema.bookAudioTracks.approved, true))
    .catch(emptyIfNotMigrated);
  return new Set(rows.map((r) => r.bookId));
}

/** The chapter, if this visitor may listen to it: staff, its author, a buyer, or anyone for a free sample. */
export async function playableTrack(trackId: string, user: SessionUser | null) {
  const [row] = await db
    .select({ track: schema.bookAudioTracks, status: schema.books.status, authorId: schema.books.authorId })
    .from(schema.bookAudioTracks)
    .innerJoin(schema.books, eq(schema.books.id, schema.bookAudioTracks.bookId))
    .where(and(eq(schema.bookAudioTracks.id, trackId)));
  if (!row) return null;
  if (user && (isStaffRole(user.role) || user.id === row.authorId)) return row.track;
  if (!row.track.approved) return null;
  if (row.track.isSample && row.status === "published") return row.track;
  return user && (await getEntitlement(user, row.track.bookId)) ? row.track : null;
}
