import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { notifyAndEmail } from "./notifications";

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

