import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { randomToken } from "@/lib/crypto";
import { slugify } from "@/lib/utils";
import { notifyAndEmail } from "./notifications";

/** A URL slug for a book title that no other book uses. */
export async function uniqueBookSlug(title: string, excludeId?: string) {
  const base = slugify(title);
  const rows = await db
    .select({ slug: schema.books.slug })
    .from(schema.books)
    .where(and(sql`${schema.books.slug} LIKE ${`${base}%`}`, excludeId ? ne(schema.books.id, excludeId) : undefined));
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 50; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}

async function followersOf(authorId: string) {
  return db
    .select({ id: schema.authorFollows.readerId })
    .from(schema.authorFollows)
    .where(eq(schema.authorFollows.authorId, authorId));
}

export async function notifyFollowersOfRelease(book: { authorId: string; title: string; authorName: string; slug: string }) {
  const followers = await followersOf(book.authorId);
  await notifyAndEmail(
    followers.map((f) => ({
      userId: f.id,
      type: "reader.new_release",
      title: `New from ${book.authorName}: "${book.title}"`,
      body: "An author you follow has just published a new book.",
      href: `/books/${book.slug}`,
    })),
  );
}

