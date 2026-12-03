import "server-only";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SessionUser } from "./auth";

/**
 * Entitlement condition: a library row belongs to the user either by user id,
 * or by email address once that email has been VERIFIED (guest purchases).
 */
function ownsCondition(user: SessionUser) {
  const byId = eq(schema.readerLibraries.userId, user.id);
  if (!user.emailVerifiedAt) return byId;
  return or(byId, and(isNull(schema.readerLibraries.userId), sql`lower(${schema.readerLibraries.email}) = lower(${user.email})`))!;
}

export async function getEntitlement(user: SessionUser, bookId: string) {
  const [row] = await db
    .select()
    .from(schema.readerLibraries)
    .where(and(eq(schema.readerLibraries.bookId, bookId), isNull(schema.readerLibraries.revokedAt), ownsCondition(user)))
    .limit(1);
  return row ?? null;
}

export async function getLibrary(user: SessionUser) {
  return db
    .select({
      entryId: schema.readerLibraries.id,
      purchasedAt: schema.readerLibraries.createdAt,
      downloadCount: schema.readerLibraries.downloadCount,
      bookId: schema.books.id,
      slug: schema.books.slug,
      title: schema.books.title,
      authorName: schema.books.authorName,
      coverUrl: schema.books.coverUrl,
      allowDownload: schema.books.allowDownload,
      percent: schema.readingProgress.percent,
      lastReadAt: schema.readingProgress.updatedAt,
    })
    .from(schema.readerLibraries)
    .innerJoin(schema.books, eq(schema.books.id, schema.readerLibraries.bookId))
    .leftJoin(
      schema.readingProgress,
      and(eq(schema.readingProgress.bookId, schema.books.id), eq(schema.readingProgress.userId, user.id)),
    )
    .where(and(isNull(schema.readerLibraries.revokedAt), ownsCondition(user)))
    .orderBy(desc(sql`coalesce(${schema.readingProgress.updatedAt}, ${schema.readerLibraries.createdAt})`));
}
