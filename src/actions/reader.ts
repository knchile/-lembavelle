"use server";

import { revalidatePath } from "next/cache";
import { and, avg, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { getCurrentUser } from "@/server/auth";
import { getEntitlement } from "@/server/library";
import { rateLimit } from "@/server/rate-limit";

const uuid = z.string().uuid();

async function recalcRating(bookId: string) {
  const [r] = await db
    .select({ avg: avg(schema.bookReviews.rating), n: count() })
    .from(schema.bookReviews)
    .where(and(eq(schema.bookReviews.bookId, bookId), eq(schema.bookReviews.status, "visible")));
  await db
    .update(schema.books)
    .set({ ratingAverage: Math.round(Number(r.avg ?? 0) * 100), ratingCount: Number(r.n) })
    .where(eq(schema.books.id, bookId));
}

export async function submitReviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in to review.");
  const parsed = z
    .object({
      bookId: uuid,
      rating: z.coerce.number().int().min(1, "Choose a rating.").max(5),
      title: z.string().trim().max(160).optional(),
      body: z.string().trim().min(10, "Please write at least a sentence.").max(4000),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please check your review.", fd, zodErrors(parsed.error));
  if (!(await rateLimit(`review:${user.id}`, 10, 3600))) return fail("Too many reviews. Try again later.", fd);
  const entitlement = await getEntitlement(user, parsed.data.bookId);
  if (!entitlement) return fail("Only readers who purchased this book can review it.");

  // One review per reader per book; resubmitting edits the existing review.
  await db
    .insert(schema.bookReviews)
    .values({
      bookId: parsed.data.bookId,
      userId: user.id,
      rating: parsed.data.rating,
      title: parsed.data.title || null,
      body: parsed.data.body,
      isVerifiedPurchase: true,
    })
    .onConflictDoUpdate({
      target: [schema.bookReviews.bookId, schema.bookReviews.userId],
      set: { rating: parsed.data.rating, title: parsed.data.title || null, body: parsed.data.body, updatedAt: new Date() },
    });
  await recalcRating(parsed.data.bookId);
  revalidatePath("/books/[slug]", "page");
  return { ok: true, message: "Thank you — your review has been saved." };
}

export async function saveProgressAction(input: { bookId: string; location: string; percent: number }) {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(input.bookId).success) return { ok: false };
  if (typeof input.location !== "string" || input.location.length > 500) return { ok: false };
  const percent = Math.max(0, Math.min(100, Math.round(Number(input.percent) || 0)));
  if (!(await getEntitlement(user, input.bookId))) return { ok: false };
  await db
    .insert(schema.readingProgress)
    .values({ userId: user.id, bookId: input.bookId, location: input.location, percent })
    .onConflictDoUpdate({
      target: [schema.readingProgress.userId, schema.readingProgress.bookId],
      set: { location: input.location, percent, updatedAt: new Date() },
    });
  return { ok: true };
}

export async function addBookmarkAction(input: { bookId: string; location: string; label: string }) {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(input.bookId).success) return { ok: false as const };
  if (!(await getEntitlement(user, input.bookId))) return { ok: false as const };
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.bookmarks)
    .where(and(eq(schema.bookmarks.userId, user.id), eq(schema.bookmarks.bookId, input.bookId)));
  if (Number(n) >= 200) return { ok: false as const };
  const [row] = await db
    .insert(schema.bookmarks)
    .values({ userId: user.id, bookId: input.bookId, location: String(input.location).slice(0, 500), label: String(input.label).slice(0, 200) })
    .returning();
  return { ok: true as const, bookmark: { id: row.id, location: row.location, label: row.label } };
}

export async function removeBookmarkAction(id: string) {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(id).success) return { ok: false };
  await db.delete(schema.bookmarks).where(and(eq(schema.bookmarks.id, id), eq(schema.bookmarks.userId, user.id)));
  return { ok: true };
}

export async function markNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) return;
  await db
    .update(schema.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  revalidatePath("/", "layout");
}

export async function updateAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in.");
  const parsed = z
    .object({
      fullName: z.string().trim().min(2).max(160),
      phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number.").or(z.literal("")),
      country: z.string().min(2).max(5),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  await db
    .update(schema.users)
    .set({
      fullName: parsed.data.fullName,
      phone: parsed.data.phone || null,
      country: parsed.data.country,
      emailNotifications: fd.get("emailNotifications") === "on",
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, user.id));
  revalidatePath("/account");
  return { ok: true, message: "Your details have been saved." };
}

