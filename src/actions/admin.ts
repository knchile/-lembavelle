"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { Role } from "@/db/schema";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { formatMoney, parseMoneyToMinor } from "@/lib/money";
import { slugify } from "@/lib/utils";
import { audit } from "@/server/audit";
import { recordManualPayout, WithdrawalError } from "@/server/earnings";
import {
  ADMIN_ROLES,
  assertUser,
  AuthError,
  destroyAllSessionsForUser,
  STAFF_ROLES,
  type SessionUser,
} from "@/server/auth";
import { missingBeforePublish, notifyFollowersOfRelease, publishBlockedMessage, uniqueBookSlug } from "@/server/books";
import { notify, notifyAndEmail } from "@/server/notifications";
import { queueLaunchKit, sendLaunchKit } from "@/server/posters";
import { verifyPayment } from "@/server/payments/service";
import { setSetting, type Settings } from "@/server/settings";
import { isAllowedImageUrl } from "@/server/storage";

const uuid = z.string().uuid();

async function admin() {
  return assertUser({ roles: ADMIN_ROLES });
}
async function staff() {
  return assertUser({ roles: STAFF_ROLES });
}

async function guarded<T extends ActionState>(fn: (u: SessionUser) => Promise<T>, roles: Role[] = ADMIN_ROLES): Promise<ActionState> {
  try {
    const u = await assertUser({ roles });
    return await fn(u);
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
}

function revalidateStore(slug?: string) {
  revalidatePath("/");
  revalidatePath("/discover");
  if (slug) revalidatePath(`/books/${slug}`);
}

// ---------------------------------------------------------------------------
// Book moderation
// ---------------------------------------------------------------------------

async function getBook(id: string) {
  if (!uuid.safeParse(id).success) return null;
  const [b] = await db.select().from(schema.books).where(eq(schema.books.id, id));
  return b ?? null;
}

/**
 * Submits an author's draft (or rejected book) for them when they can't do it
 * themselves. The book then goes through the normal review and publish steps.
 * The admin must confirm the author agreed, and how; both are audited and the
 * author is notified.
 */
export async function adminSubmitForAuthorAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book) return fail("Book not found.");
    if (!["draft", "rejected"].includes(book.status)) return fail("Only draft or rejected books can be submitted for the author.");
    const consent = String(fd.get("consent") ?? "").trim();
    if (fd.get("agreed") !== "on") return fail("Please confirm that the author has agreed.", fd);
    if (consent.length < 5) return fail("Please note how the author agreed.", fd, { consent: "For example: WhatsApp message, 31 Dec." });
    const [author] = await db.select({ status: schema.users.status }).from(schema.users).where(eq(schema.users.id, book.authorId));
    if (author?.status !== "active") return fail("This author account is suspended.");
    const missing = await missingBeforePublish(book);
    if (missing.length) return fail(`Before submitting, please add ${missing.join(" and ")}.`, fd);

    const now = new Date();
    // Re-check the status in the update so a simultaneous author submission isn't overwritten.
    const updated = await db
      .update(schema.books)
      .set({ status: "submitted", submittedAt: now, rejectionReason: null, updatedAt: now })
      .where(and(eq(schema.books.id, book.id), eq(schema.books.status, book.status)))
      .returning({ id: schema.books.id });
    if (!updated.length) return fail("This book has just changed. Refresh the page and try again.");
    await audit({
      actorId: u.id,
      action: "book.submitted_by_admin",
      entityType: "book",
      entityId: book.id,
      details: { authorId: book.authorId, previousStatus: book.status, consent: consent.slice(0, 500) },
    });
    await notifyAndEmail([
      {
        userId: book.authorId,
        type: "author.book_submitted_for_you",
        title: `We submitted "${book.title}" for you`,
        body: "Our team submitted your book for review on your behalf, as agreed. If you didn't agree to this, please contact us.",
        href: `/dashboard/books/${book.id}`,
      },
    ]);
    revalidatePath(`/admin/books/${book.id}`);
    revalidatePath("/admin/books");
    return { ok: true, message: "Submitted for the author. You can now review and publish it." };
  });
}

export async function startReviewAction(fd: FormData) {
  const u = await admin();
  const book = await getBook(String(fd.get("bookId")));
  if (!book || book.status !== "submitted") return;
  await db.update(schema.books).set({ status: "under_review", updatedAt: new Date() }).where(eq(schema.books.id, book.id));
  await audit({ actorId: u.id, action: "book.review_started", entityType: "book", entityId: book.id });
  revalidatePath(`/admin/books/${book.id}`);
}

export async function approveBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book || !["submitted", "under_review"].includes(book.status)) return fail("This book is not awaiting review.");
    const publish = fd.get("publish") === "1";
    if (publish) {
      const missing = await missingBeforePublish(book);
      if (missing.length) return fail(publishBlockedMessage(missing));
    }
    await db
      .update(schema.books)
      .set({
        status: publish ? "published" : "approved",
        publishedAt: publish ? (book.publishedAt ?? new Date()) : book.publishedAt,
        rejectionReason: null,
        adminNotes: String(fd.get("note") ?? "") || book.adminNotes,
        updatedAt: new Date(),
      })
      .where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: publish ? "book.approved_published" : "book.approved", entityType: "book", entityId: book.id });
    // Going live for the first time: the launch-kit email (with posters) is
    // the author's email, so only add the in-app notification here.
    const firstLive = publish && !book.publishedAt;
    await (firstLive ? notify : notifyAndEmail)([
      {
        userId: book.authorId,
        type: "author.book_approved",
        title: `"${book.title}" has been approved`,
        body: publish ? "Congratulations — your book is now live in the lembavelle. bookstore." : "Congratulations — publish it from your dashboard whenever you're ready.",
        href: publish ? `/books/${book.slug}` : `/dashboard/books/${book.id}`,
      },
    ]);
    if (publish) {
      await notifyFollowersOfRelease(book);
      if (!book.publishedAt) queueLaunchKit(book.id);
    }
    revalidateStore(book.slug);
    revalidatePath(`/admin/books/${book.id}`);
    return {
      ok: true,
      message: publish
        ? book.publishedAt
          ? "Approved and published."
          : "Approved and published. The launch posters are being emailed to the author and to you."
        : "Approved. The author can now publish it.",
    };
  }, STAFF_ROLES);
}

/** Email the launch posters again (or for the first time, for books published before this feature). */
export async function sendLaunchKitAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book || book.status !== "published") return fail("Only live books have launch posters.");
    const r = await sendLaunchKit(book.id, { onlyOnce: false });
    if (!r.sent) return fail("The posters could not be sent. Please try again in a minute.");
    await db.update(schema.books).set({ launchKitSentAt: new Date() }).where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.launch_kit_sent", entityType: "book", entityId: book.id });
    revalidatePath(`/admin/books/${book.id}`);
    if (!r.attached) return fail("The email went out, but the posters could not be rendered. Use the download links instead.");
    return { ok: true, message: "Launch posters emailed to the author and to you." };
  }, STAFF_ROLES);
}

export async function rejectBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    const reason = String(fd.get("reason") ?? "").trim();
    if (!book) return fail("Book not found.");
    if (reason.length < 10) return fail("Please explain the reason to the author (at least 10 characters).", fd, { reason: "Required." });
    if (!["submitted", "under_review", "approved"].includes(book.status)) return fail("This book is not awaiting review.");
    await db
      .update(schema.books)
      .set({ status: "rejected", rejectionReason: reason.slice(0, 2000), updatedAt: new Date() })
      .where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.rejected", entityType: "book", entityId: book.id, details: { reason } });
    await notifyAndEmail([
      {
        userId: book.authorId,
        type: "author.book_rejected",
        title: `"${book.title}" needs changes`,
        body: `Our editors could not approve this submission yet: ${reason}`,
        href: `/dashboard/books/${book.id}`,
      },
    ]);
    revalidatePath(`/admin/books/${book.id}`);
    return { ok: true, message: "Rejected. The author has been notified." };
  }, STAFF_ROLES);
}

export async function unpublishBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    const reason = String(fd.get("reason") ?? "").trim();
    if (!book || book.status !== "published") return fail("Only published books can be unpublished.");
    if (reason.length < 5) return fail("Please give a reason.", fd);
    await db
      .update(schema.books)
      .set({ status: "unpublished", isFeatured: false, rejectionReason: reason, updatedAt: new Date() })
      .where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.unpublished_by_admin", entityType: "book", entityId: book.id, details: { reason } });
    await notifyAndEmail([
      {
        userId: book.authorId,
        type: "author.book_unpublished",
        title: `"${book.title}" was unpublished`,
        body: `Reason: ${reason}`,
        href: `/dashboard/books/${book.id}`,
      },
    ]);
    revalidateStore(book.slug);
    return { ok: true, message: "Book unpublished. Existing buyers keep access." };
  });
}

export async function republishBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book || !["unpublished", "approved"].includes(book.status)) return fail("This book can't be published from its current state.");
    const missing = await missingBeforePublish(book);
    if (missing.length) return fail(publishBlockedMessage(missing));
    await db
      .update(schema.books)
      .set({ status: "published", publishedAt: book.publishedAt ?? new Date(), updatedAt: new Date() })
      .where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.published_by_admin", entityType: "book", entityId: book.id });
    if (!book.publishedAt) {
      // First time live (approved earlier with "Approve only"): tell the author and their followers.
      await notify([
        {
          userId: book.authorId,
          type: "author.book_approved",
          title: `"${book.title}" is now live`,
          body: "Congratulations — your book is now on sale in the lembavelle. bookstore.",
          href: `/books/${book.slug}`,
        },
      ]);
      await notifyFollowersOfRelease(book);
      queueLaunchKit(book.id);
    }
    revalidateStore(book.slug);
    revalidatePath(`/admin/books/${book.id}`);
    return { ok: true, message: book.publishedAt ? "Published." : "Published. The launch posters are being emailed to the author and to you." };
  });
}

/** Remove inappropriate content: unpublish AND revoke reader access (use sparingly). */
export async function removeBookContentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    if (u.role !== "super_admin") return fail("Only a Super Administrator can remove content from readers' libraries.");
    const book = await getBook(String(fd.get("bookId")));
    const reason = String(fd.get("reason") ?? "").trim();
    if (!book) return fail("Book not found.");
    if (reason.length < 10) return fail("A detailed reason is required.", fd);
    await db.transaction(async (tx) => {
      await tx
        .update(schema.books)
        .set({ status: "unpublished", isFeatured: false, rejectionReason: `Removed: ${reason}`, updatedAt: new Date() })
        .where(eq(schema.books.id, book.id));
      await tx.update(schema.readerLibraries).set({ revokedAt: new Date() }).where(eq(schema.readerLibraries.bookId, book.id));
    });
    await audit({ actorId: u.id, action: "book.removed", entityType: "book", entityId: book.id, details: { reason } });
    revalidateStore(book.slug);
    return { ok: true, message: "Content removed and access revoked. Consider refunds for affected buyers." };
  });
}

export async function toggleBookFlagAction(fd: FormData) {
  const u = await admin();
  const book = await getBook(String(fd.get("bookId")));
  const flag = fd.get("flag");
  if (!book || (flag !== "isFeatured" && flag !== "isBestseller")) return;
  await db.update(schema.books).set({ [flag]: !book[flag] }).where(eq(schema.books.id, book.id));
  await audit({ actorId: u.id, action: `book.${flag}.${!book[flag]}`, entityType: "book", entityId: book.id });
  revalidateStore(book.slug);
  revalidatePath("/admin/books");
  revalidatePath(`/admin/books/${book.id}`);
}

/** Mark the top N books by confirmed sales in the last 30 days as bestsellers. */
export async function recomputeBestsellersAction(fd: FormData) {
  const u = await admin();
  const top = Math.min(50, Math.max(1, Number(fd.get("top")) || 10));
  await db.transaction(async (tx) => {
    await tx.update(schema.books).set({ isBestseller: false });
    await tx.execute(sql`
      UPDATE books SET is_bestseller = true WHERE id IN (
        SELECT e.book_id FROM author_earnings e JOIN order_items oi ON oi.id = e.order_item_id
        WHERE e.created_at > now() - interval '30 days'
        GROUP BY e.book_id ORDER BY sum(oi.quantity) DESC LIMIT ${top})`);
  });
  await audit({ actorId: u.id, action: "books.bestsellers_recomputed", entityType: "book", details: { top } });
  revalidateStore();
  revalidatePath("/admin/books");
}

export async function approvePendingChangesAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book?.pendingChanges) return fail("No pending changes.");
    const changes = { ...book.pendingChanges };
    if ("categoryId" in changes && !changes.categoryId) return fail("These edits would remove the book's category. Reject them, or set a category first.");
    const fileKeys = Object.keys(changes).filter((k) => k.startsWith("file_"));
    for (const k of fileKeys) delete changes[k];
    const allowed = new Set(["title", "subtitle", "description", "authorName", "coverUrl", "categoryId", "genre", "language", "isbn", "publicationDate", "edition", "publisherName", "pageCount", "keywords"]);
    const update = Object.fromEntries(Object.entries(changes).filter(([k]) => allowed.has(k)));
    await db.transaction(async (tx) => {
      // Promote staged files: replace the live file of the same kind.
      const pending = await tx
        .select()
        .from(schema.bookFiles)
        .where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.pending, true)));
      for (const f of pending) {
        await tx
          .delete(schema.bookFiles)
          .where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.kind, f.kind), eq(schema.bookFiles.pending, false)));
        await tx.update(schema.bookFiles).set({ pending: false }).where(eq(schema.bookFiles.id, f.id));
      }
      await tx
        .update(schema.books)
        .set({ ...update, pendingChanges: null, pendingChangesAt: null, updatedAt: new Date() })
        .where(eq(schema.books.id, book.id));
    });
    await audit({ actorId: u.id, action: "book.changes_approved", entityType: "book", entityId: book.id, details: { fields: Object.keys(book.pendingChanges) } });
    await notifyAndEmail([
      { userId: book.authorId, type: "author.changes_approved", title: `Your changes to "${book.title}" are live`, href: `/dashboard/books/${book.id}` },
    ]);
    revalidateStore(book.slug);
    return { ok: true, message: "Changes approved and applied." };
  }, STAFF_ROLES);
}

export async function rejectPendingChangesAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    const reason = String(fd.get("reason") ?? "").trim();
    if (!book?.pendingChanges) return fail("No pending changes.");
    await db.delete(schema.bookFiles).where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.pending, true)));
    await db.update(schema.books).set({ pendingChanges: null, pendingChangesAt: null }).where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.changes_rejected", entityType: "book", entityId: book.id, details: { reason } });
    await notifyAndEmail([
      {
        userId: book.authorId,
        type: "author.changes_rejected",
        title: `Your changes to "${book.title}" were not approved`,
        body: reason || undefined,
        href: `/dashboard/books/${book.id}`,
      },
    ]);
    return { ok: true, message: "Changes discarded and the author notified." };
  }, STAFF_ROLES);
}

export async function adminEditBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book) return fail("Book not found.");
    const parsed = z
      .object({
        title: z.string().trim().min(1).max(200),
        subtitle: z.string().trim().max(250),
        authorName: z.string().trim().min(2).max(160),
        genre: z.string().trim().max(80),
        publisherName: z.string().trim().max(160).optional().default(""),
        description: z.string().trim().max(20000),
        categoryId: z.string().uuid({ message: "Choose a category." }),
        price: z.string(),
        promoPrice: z.string(),
        adminNotes: z.string().max(4000),
        allowDownload: z.string().optional(),
      })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    const price = parseMoneyToMinor(d.price);
    const promo = d.promoPrice ? parseMoneyToMinor(d.promoPrice) : null;
    if (price === null || (d.promoPrice && (promo === null || promo >= price))) return fail("Invalid price.", fd, { price: "Check prices." });
    const [category] = await db.select({ id: schema.bookCategories.id }).from(schema.bookCategories).where(eq(schema.bookCategories.id, d.categoryId));
    if (!category) return fail("Please correct the highlighted fields.", fd, { categoryId: "Choose a category." });
    await db
      .update(schema.books)
      .set({
        title: d.title,
        subtitle: d.subtitle || null,
        authorName: d.authorName,
        genre: d.genre || null,
        publisherName: d.publisherName || null,
        description: d.description,
        categoryId: d.categoryId,
        priceMinor: price,
        promoPriceMinor: promo,
        adminNotes: d.adminNotes || null,
        allowDownload: d.allowDownload === "on",
        updatedAt: new Date(),
      })
      .where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.edited_by_admin", entityType: "book", entityId: book.id });
    revalidateStore(book.slug);
    return { ok: true, message: "Book updated." };
  });
}

/** Sets or replaces a book's cover image. Applies immediately, including on live books. */
export async function adminSetBookCoverAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const book = await getBook(String(fd.get("bookId")));
    if (!book) return fail("Book not found.");
    const coverUrl = String(fd.get("coverUrl") ?? "").trim();
    if (!coverUrl) return fail("Choose an image first.");
    if (coverUrl.length > 500 || !isAllowedImageUrl(coverUrl)) return fail("Please upload the cover using the uploader.");
    await db.update(schema.books).set({ coverUrl, updatedAt: new Date() }).where(eq(schema.books.id, book.id));
    await audit({ actorId: u.id, action: "book.cover_set_by_admin", entityType: "book", entityId: book.id });
    revalidateStore(book.slug);
    revalidatePath(`/admin/books/${book.id}`);
    return { ok: true, message: "Cover saved." };
  });
}

/**
 * Creates a book on an author's behalf, for authors who send their manuscript
 * to the team instead of uploading it themselves. The book belongs to the
 * author (their earnings, their dashboard) and starts in the review queue, so
 * an admin uploads the files and cover, then approves it as usual.
 */
export async function adminCreateBookForAuthorAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = z
      .object({
        authorId: z.string().uuid(),
        title: z.string().trim().min(1, "A title is required.").max(200),
        authorName: z.string().trim().min(2, "Enter the author name as it should appear.").max(160),
        categoryId: z.string().uuid({ message: "Choose a category." }),
        price: z.string().trim().min(1, "Set a price."),
      })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    const priceMinor = parseMoneyToMinor(d.price);
    if (priceMinor === null || priceMinor <= 0) return fail("Please correct the highlighted fields.", fd, { price: "Enter a valid price, e.g. 30." });

    const [author] = await db.select().from(schema.users).where(eq(schema.users.id, d.authorId));
    if (!author || author.role !== "author") return fail("Books can only be added to author accounts.");
    if (author.status !== "active") return fail("This author account is suspended.");

    const [category] = await db.select({ id: schema.bookCategories.id }).from(schema.bookCategories).where(eq(schema.bookCategories.id, d.categoryId));
    if (!category) return fail("Please correct the highlighted fields.", fd, { categoryId: "Choose a category." });

    const now = new Date();
    const [book] = await db
      .insert(schema.books)
      .values({
        authorId: author.id,
        slug: await uniqueBookSlug(d.title),
        status: "submitted",
        submittedAt: now,
        title: d.title,
        authorName: d.authorName,
        categoryId: d.categoryId,
        priceMinor,
        allowDownload: false,
        adminNotes: `Added by ${u.email} on the author's behalf.`,
      })
      .returning();
    await audit({ actorId: u.id, action: "book.created_by_admin", entityType: "book", entityId: book.id, details: { authorId: author.id } });
    revalidatePath(`/admin/users/${author.id}`);
    return { ok: true, message: "Book created.", redirectTo: `/admin/books/${book.id}?created=1` };
  });
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function setUserStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const id = String(fd.get("userId"));
    const status = fd.get("status") === "suspended" ? "suspended" : "active";
    const reason = String(fd.get("reason") ?? "").trim();
    if (!uuid.safeParse(id).success || id === u.id) return fail("You cannot change your own status.");
    const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    if (!target) return fail("User not found.");
    if (target.role === "super_admin" && u.role !== "super_admin") return fail("Only a Super Administrator can suspend this account.");
    if (status === "suspended" && reason.length < 5) return fail("Please record a reason for the suspension.", fd);
    await db
      .update(schema.users)
      .set({ status, suspendedReason: status === "suspended" ? reason : null, updatedAt: new Date() })
      .where(eq(schema.users.id, id));
    if (status === "suspended") await destroyAllSessionsForUser(id);
    await audit({ actorId: u.id, action: `user.${status}`, entityType: "user", entityId: id, details: { reason } });
    revalidatePath(`/admin/users/${id}`);
    return { ok: true, message: status === "suspended" ? "Account suspended and signed out." : "Account reactivated." };
  });
}

/**
 * Mark a user's email as verified by hand, for when the owner has confirmed
 * the address another way (e.g. before SMTP is configured). Audited.
 */
export async function verifyUserEmailAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const id = String(fd.get("userId"));
    if (!uuid.safeParse(id).success || id === u.id) return fail("Invalid request.");
    const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    if (!target) return fail("User not found.");
    if (target.emailVerifiedAt) return { ok: true, message: "Email is already verified." };
    await db.update(schema.users).set({ emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(schema.users.id, id));
    await audit({ actorId: u.id, action: "user.email_verified_by_admin", entityType: "user", entityId: id, details: { email: target.email } });
    revalidatePath(`/admin/users/${id}`);
    return { ok: true, message: "Email marked as verified." };
  });
}

export async function setUserRoleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    if (u.role !== "super_admin") return fail("Only a Super Administrator can change roles.");
    const id = String(fd.get("userId"));
    const role = z.enum(["super_admin", "admin", "editor", "author", "reader"]).safeParse(fd.get("role"));
    if (!uuid.safeParse(id).success || !role.success) return fail("Invalid request.");
    if (id === u.id) return fail("You cannot change your own role.");
    const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    if (!target) return fail("User not found.");
    await db.transaction(async (tx) => {
      await tx.update(schema.users).set({ role: role.data, updatedAt: new Date() }).where(eq(schema.users.id, id));
      if (role.data === "author") {
        const [p] = await tx.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, id));
        if (!p) {
          await tx.insert(schema.authorProfiles).values({
            userId: id,
            slug: `${slugify(target.fullName)}-${id.slice(0, 6)}`,
            displayName: target.fullName,
            country: target.country.length === 2 ? target.country : "ZM",
          });
        }
      }
    });
    await destroyAllSessionsForUser(id);
    await audit({ actorId: u.id, action: "user.role_changed", entityType: "user", entityId: id, details: { from: target.role, to: role.data } });
    revalidatePath(`/admin/users/${id}`);
    return { ok: true, message: `Role changed to ${role.data.replace("_", " ")}.` };
  });
}

export async function toggleFeaturedAuthorAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("userId"));
  if (!uuid.safeParse(id).success) return;
  await db
    .update(schema.authorProfiles)
    .set({ isFeatured: sql`NOT ${schema.authorProfiles.isFeatured}` })
    .where(eq(schema.authorProfiles.userId, id));
  await audit({ actorId: u.id, action: "author.featured_toggled", entityType: "user", entityId: id });
  revalidatePath("/");
  revalidatePath(`/admin/users/${id}`);
}

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------

const manualPayoutSchema = z.object({
  authorId: uuid,
  amount: z.string().trim().min(1, "Enter the amount you paid."),
  payoutMethod: z.enum(["mobile_money", "bank", "other"]),
  network: z.string().trim().max(32).optional(),
  reference: z.string().trim().min(3, "Enter the transaction reference from your payment.").max(128),
  paidOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date you paid.")
    .refine((d) => !Number.isNaN(Date.parse(d)) && Date.parse(d) <= Date.now(), "The date can't be in the future."),
  note: z.string().trim().max(500).optional(),
});

/** Record a payout already sent to an author outside the withdrawal-request flow. */
export async function recordManualPayoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = manualPayoutSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please check the form.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    const amountMinor = parseMoneyToMinor(d.amount);
    if (!amountMinor || amountMinor <= 0) return fail("Enter a valid amount.", fd, { amount: "Enter a valid amount, e.g. 120 or 120.50." });
    const [author] = await db
      .select({ id: schema.users.id, role: schema.users.role })
      .from(schema.users)
      .where(eq(schema.users.id, d.authorId));
    if (!author || author.role !== "author") return fail("Author not found.");
    let row;
    try {
      row = await recordManualPayout({
        authorId: author.id,
        amountMinor,
        payoutMethod: d.payoutMethod,
        network: d.payoutMethod === "mobile_money" ? d.network || undefined : undefined,
        reference: d.reference,
        // Midday Lusaka time on the chosen date, so the date never shifts across time zones.
        paidAt: new Date(`${d.paidOn}T12:00:00+02:00`),
        note: d.note || undefined,
        adminId: u.id,
      });
    } catch (e) {
      if (e instanceof WithdrawalError) return fail(e.message, fd, { amount: e.message });
      throw e;
    }
    await audit({
      actorId: u.id,
      action: "withdrawal.recorded_manual",
      entityType: "withdrawal",
      entityId: row.id,
      details: { authorId: author.id, amountMinor, reference: d.reference, paidOn: d.paidOn },
    });
    await notifyAndEmail([
      {
        userId: author.id,
        type: "author.withdrawal_paid",
        title: `Payout of ${formatMoney(amountMinor)} sent`,
        body: `Lembavelle sent you ${formatMoney(amountMinor)} on ${d.paidOn}. Reference: ${d.reference}. It's now shown under Withdrawals in your earnings.`,
        href: "/dashboard/earnings",
      },
    ]);
    revalidatePath(`/admin/users/${author.id}`);
    revalidatePath("/admin/withdrawals");
    return { ok: true, message: `Payout of ${formatMoney(amountMinor)} recorded. The author has been notified.` };
  });
}

export async function processWithdrawalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const id = String(fd.get("withdrawalId"));
    const decision = z.enum(["approve", "reject", "paid"]).safeParse(fd.get("decision"));
    if (!uuid.safeParse(id).success || !decision.success) return fail("Invalid request.");
    const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
    const reference = String(fd.get("reference") ?? "").trim().slice(0, 128);
    const [w] = await db.select().from(schema.withdrawalRequests).where(eq(schema.withdrawalRequests.id, id));
    if (!w) return fail("Withdrawal not found.");

    const transitions: Record<string, string[]> = { approve: ["requested"], reject: ["requested", "approved"], paid: ["approved"] };
    if (!transitions[decision.data].includes(w.status)) return fail(`Cannot ${decision.data} a ${w.status} withdrawal.`);
    if (decision.data === "reject" && note.length < 5) return fail("Please give the author a reason.", fd);
    if (decision.data === "paid" && !reference) return fail("Enter the payout transaction reference.", fd);

    const status = decision.data === "approve" ? "approved" : decision.data === "reject" ? "rejected" : "paid";
    const [updated] = await db
      .update(schema.withdrawalRequests)
      .set({
        status,
        adminNote: note || w.adminNote,
        payoutReference: reference || w.payoutReference,
        processedBy: u.id,
        processedAt: new Date(),
      })
      .where(and(eq(schema.withdrawalRequests.id, id), eq(schema.withdrawalRequests.status, w.status)))
      .returning();
    if (!updated) return fail("This withdrawal was updated by someone else. Refresh and try again.");
    await audit({ actorId: u.id, action: `withdrawal.${status}`, entityType: "withdrawal", entityId: id, details: { amountMinor: w.amountMinor, reference, note } });
    const titles = { approved: "Your withdrawal was approved", rejected: "Your withdrawal was declined", paid: "Your withdrawal has been paid" };
    await notifyAndEmail([
      {
        userId: w.authorId,
        type: `author.withdrawal_${status}`,
        title: titles[status],
        body: status === "rejected" ? `Reason: ${note}. The amount has been returned to your available balance.` : status === "paid" ? `Reference: ${reference}` : "Payment is being processed.",
        href: "/dashboard/earnings",
      },
    ]);
    revalidatePath("/admin/withdrawals");
    return { ok: true, message: `Withdrawal ${status}.` };
  });
}

export async function verifyPaymentNowAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("paymentId"));
  if (!uuid.safeParse(id).success) return;
  const result = await verifyPayment(id, "admin");
  await audit({ actorId: u.id, action: "payment.manual_verify", entityType: "payment", entityId: id, details: result });
  revalidatePath("/admin/payments");
}

export async function updateFulfillmentAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("itemId"));
  const status = z.enum(["pending", "shipped", "delivered"]).safeParse(fd.get("status"));
  if (!uuid.safeParse(id).success || !status.success) return;
  await db.update(schema.orderItems).set({ fulfillmentStatus: status.data }).where(eq(schema.orderItems.id, id));
  await audit({ actorId: u.id, action: `fulfillment.${status.data}`, entityType: "order_item", entityId: id });
  revalidatePath("/admin/orders");
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function moderateReviewAction(fd: FormData) {
  const u = await staff();
  const id = String(fd.get("reviewId"));
  const op = fd.get("op");
  if (!uuid.safeParse(id).success) return;
  const [r] = await db.select().from(schema.bookReviews).where(eq(schema.bookReviews.id, id));
  if (!r) return;
  if (op === "delete") await db.delete(schema.bookReviews).where(eq(schema.bookReviews.id, id));
  else await db.update(schema.bookReviews).set({ status: op === "hide" ? "hidden" : "visible" }).where(eq(schema.bookReviews.id, id));
  const [agg] = await db
    .select({ avg: sql<string>`coalesce(avg(rating),0)`, n: sql<number>`count(*)::int` })
    .from(schema.bookReviews)
    .where(and(eq(schema.bookReviews.bookId, r.bookId), eq(schema.bookReviews.status, "visible")));
  await db
    .update(schema.books)
    .set({ ratingAverage: Math.round(Number(agg.avg) * 100), ratingCount: agg.n })
    .where(eq(schema.books.id, r.bookId));
  await audit({ actorId: u.id, action: `review.${op}`, entityType: "review", entityId: id });
  revalidatePath("/admin/reviews");
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = z
      .object({
        id: z.string().uuid().or(z.literal("")),
        name: z.string().trim().min(2).max(120),
        description: z.string().trim().max(500),
        sortOrder: z.coerce.number().int().min(0).max(999),
      })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please check the category details.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    const isActive = fd.get("isActive") === "on";
    if (d.id) {
      await db
        .update(schema.bookCategories)
        .set({ name: d.name, description: d.description || null, sortOrder: d.sortOrder, isActive })
        .where(eq(schema.bookCategories.id, d.id));
    } else {
      const slug = slugify(d.name);
      const [exists] = await db.select().from(schema.bookCategories).where(eq(schema.bookCategories.slug, slug));
      if (exists) return fail("A category with this name already exists.", fd);
      await db.insert(schema.bookCategories).values({ name: d.name, slug, description: d.description || null, sortOrder: d.sortOrder, isActive: true });
    }
    await audit({ actorId: u.id, action: d.id ? "category.updated" : "category.created", entityType: "category", entityId: d.id || null, details: { name: d.name } });
    revalidatePath("/admin/categories");
    revalidatePath("/categories");
    return { ok: true, message: "Category saved." };
  });
}

export async function deleteCategoryAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("id"));
  if (!uuid.safeParse(id).success) return;
  // Books keep existing; their category is set to NULL by the FK rule.
  await db.delete(schema.bookCategories).where(eq(schema.bookCategories.id, id));
  await audit({ actorId: u.id, action: "category.deleted", entityType: "category", entityId: id });
  revalidatePath("/admin/categories");
  revalidatePath("/categories");
}

// ---------------------------------------------------------------------------
// The Reading Room (articles) — editors allowed
// ---------------------------------------------------------------------------

export async function saveArticleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = z
      .object({
        id: z.string().uuid().or(z.literal("")),
        title: z.string().trim().min(3).max(200),
        slug: z.string().trim().max(200),
        excerpt: z.string().trim().max(400),
        body: z.string().trim().max(100000),
        category: z.enum(["interviews", "reviews", "news", "writing_advice", "publishing_guides", "african_literature", "upcoming", "events"]),
        bylineName: z.string().trim().max(160),
        featuredImageUrl: z.string().trim().max(500),
        seoTitle: z.string().trim().max(70),
        seoDescription: z.string().trim().max(170),
        status: z.enum(["draft", "published", "archived"]),
      })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    if (!isAllowedImageUrl(d.featuredImageUrl || null)) return fail("Use the uploader for the featured image.", fd);
    const slug = slugify(d.slug || d.title);
    const [clash] = await db.select({ id: schema.blogArticles.id }).from(schema.blogArticles).where(eq(schema.blogArticles.slug, slug));
    if (clash && clash.id !== d.id) return fail("Another article already uses this URL slug.", fd, { slug: "Slug in use." });
    const values = {
      title: d.title,
      slug,
      excerpt: d.excerpt || null,
      body: d.body,
      category: d.category,
      bylineName: d.bylineName || u.fullName,
      featuredImageUrl: d.featuredImageUrl || null,
      seoTitle: d.seoTitle || null,
      seoDescription: d.seoDescription || null,
      status: d.status,
      updatedAt: new Date(),
    };
    let id = d.id;
    if (id) {
      const [prev] = await db.select().from(schema.blogArticles).where(eq(schema.blogArticles.id, id));
      if (!prev) return fail("Article not found.");
      await db
        .update(schema.blogArticles)
        .set({ ...values, publishedAt: d.status === "published" ? (prev.publishedAt ?? new Date()) : prev.publishedAt })
        .where(eq(schema.blogArticles.id, id));
    } else {
      const [row] = await db
        .insert(schema.blogArticles)
        .values({ ...values, authorUserId: u.id, publishedAt: d.status === "published" ? new Date() : null })
        .returning();
      id = row.id;
    }
    await audit({ actorId: u.id, action: d.id ? "article.updated" : "article.created", entityType: "article", entityId: id, details: { status: d.status } });
    revalidatePath("/reading-room");
    revalidatePath(`/reading-room/${slug}`);
    revalidatePath("/");
    return { ok: true, message: "Article saved.", redirectTo: d.id ? undefined : `/admin/articles/${id}` };
  }, STAFF_ROLES);
}

export async function deleteArticleAction(fd: FormData) {
  const u = await staff();
  const id = String(fd.get("id"));
  if (!uuid.safeParse(id).success) return;
  await db.delete(schema.blogArticles).where(eq(schema.blogArticles.id, id));
  await audit({ actorId: u.id, action: "article.deleted", entityType: "article", entityId: id });
  revalidatePath("/admin/articles");
  revalidatePath("/reading-room");
}

// ---------------------------------------------------------------------------
// Site pages, banners, messages, newsletter
// ---------------------------------------------------------------------------

export async function savePageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = z
      .object({ slug: z.string().min(1).max(100), title: z.string().trim().min(2).max(200), body: z.string().max(100000), seoDescription: z.string().trim().max(170) })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please check the page details.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    await db
      .update(schema.sitePages)
      .set({ title: d.title, body: d.body, seoDescription: d.seoDescription || null, updatedAt: new Date() })
      .where(eq(schema.sitePages.slug, d.slug));
    await audit({ actorId: u.id, action: "page.updated", entityType: "page", entityId: d.slug });
    revalidatePath(`/${d.slug}`);
    return { ok: true, message: "Page saved." };
  }, STAFF_ROLES);
}

export async function saveBannerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const parsed = z
      .object({
        id: z.string().uuid().or(z.literal("")),
        eyebrow: z.string().trim().max(80),
        title: z.string().trim().min(2).max(160),
        body: z.string().trim().max(400),
        ctaLabel: z.string().trim().max(60),
        ctaHref: z
          .string()
          .trim()
          .max(300)
          .refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Use a relative path (/discover) or https:// URL."),
        sortOrder: z.coerce.number().int().min(0).max(99),
        imageUrl: z.string().trim().max(500).optional().default(""),
      })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return fail("Please check the banner.", fd, zodErrors(parsed.error));
    const d = parsed.data;
    if (!isAllowedImageUrl(d.imageUrl || null)) return fail("Use the uploader for the banner image.", fd);
    const values = {
      eyebrow: d.eyebrow || null,
      title: d.title,
      body: d.body || null,
      ctaLabel: d.ctaLabel || null,
      ctaHref: d.ctaHref || null,
      sortOrder: d.sortOrder,
      imageUrl: d.imageUrl || null,
      isActive: fd.get("isActive") === "on",
    };
    if (d.id) await db.update(schema.homepageBanners).set(values).where(eq(schema.homepageBanners.id, d.id));
    else await db.insert(schema.homepageBanners).values(values);
    await audit({ actorId: u.id, action: "banner.saved", entityType: "banner", entityId: d.id || null });
    revalidatePath("/");
    revalidatePath("/admin/content");
    return { ok: true, message: "Banner saved." };
  });
}

export async function deleteBannerAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("id"));
  if (!uuid.safeParse(id).success) return;
  await db.delete(schema.homepageBanners).where(eq(schema.homepageBanners.id, id));
  await audit({ actorId: u.id, action: "banner.deleted", entityType: "banner", entityId: id });
  revalidatePath("/");
  revalidatePath("/admin/content");
}

export async function resolveMessageAction(fd: FormData) {
  await admin();
  const id = String(fd.get("id"));
  if (!uuid.safeParse(id).success) return;
  await db.update(schema.contactMessages).set({ isResolved: sql`NOT ${schema.contactMessages.isResolved}` }).where(eq(schema.contactMessages.id, id));
  revalidatePath("/admin/messages");
}

export async function setSubscriberStatusAction(fd: FormData) {
  const u = await admin();
  const id = String(fd.get("id"));
  if (!uuid.safeParse(id).success) return;
  const status = fd.get("status") === "unsubscribed" ? "unsubscribed" : "subscribed";
  await db.update(schema.newsletterSubscribers).set({ status }).where(eq(schema.newsletterSubscribers.id, id));
  await audit({ actorId: u.id, action: `newsletter.${status}`, entityType: "subscriber", entityId: id });
  revalidatePath("/admin/newsletter");
}

// ---------------------------------------------------------------------------
// Platform settings (Super Administrator + Administrator)
// ---------------------------------------------------------------------------

export async function saveSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guarded(async (u) => {
    const commissionPct = Number(fd.get("commission_pct"));
    if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 90) {
      return fail("Commission must be between 0% and 90%.", fd, { commission_pct: "0–90" });
    }
    const minWithdrawal = parseMoneyToMinor(String(fd.get("min_withdrawal") ?? ""));
    if (minWithdrawal === null) return fail("Enter a valid minimum withdrawal.", fd, { min_withdrawal: "Invalid amount." });
    const holdDays = Math.floor(Number(fd.get("earnings_hold_days")));
    const downloads = Math.floor(Number(fd.get("download_limit")));
    if (!(holdDays >= 0 && holdDays <= 90)) return fail("Holding period must be 0–90 days.", fd);
    if (!(downloads >= 0 && downloads <= 100)) return fail("Download limit must be 0–100.", fd);
    const methods = fd.getAll("payment_methods").map(String).filter((m) => m === "mobile_money" || m === "card");
    if (methods.length === 0) return fail("Enable at least one payment method.", fd);
    const contactEmail = String(fd.get("contact_email") ?? "").trim();
    if (!z.string().email().safeParse(contactEmail).success) return fail("Enter a valid contact email.", fd);
    const pixelId = String(fd.get("meta_pixel_id") ?? "").replace(/\s/g, "");
    if (pixelId && !/^\d{10,20}$/.test(pixelId)) {
      return fail("The Meta Pixel ID is the 15–16 digit number shown in Meta Events Manager.", fd, { meta_pixel_id: "Digits only." });
    }
    const social: Record<string, string> = {};
    for (const k of ["facebook", "instagram", "x", "linkedin", "tiktok"]) {
      const v = String(fd.get(`social_${k}`) ?? "").trim();
      if (v && !/^https:\/\//.test(v)) return fail(`${k} link must start with https://`, fd);
      social[k] = v;
    }
    const before = await db.select().from(schema.platformSettings).where(inArray(schema.platformSettings.key, ["commission_bps"]));
    const next: Partial<Settings> = {
      commission_bps: Math.round(commissionPct * 100),
      min_withdrawal_minor: minWithdrawal,
      earnings_hold_days: holdDays,
      download_limit: downloads,
      payment_methods: methods,
      email_notifications_enabled: fd.get("email_notifications_enabled") === "on",
      site_announcement: String(fd.get("site_announcement") ?? "").trim().slice(0, 200),
      social_links: social,
      contact_email: contactEmail,
      meta_pixel_id: pixelId,
    };
    for (const [k, v] of Object.entries(next)) await setSetting(k as keyof Settings, v as never, u.id);
    await audit({
      actorId: u.id,
      action: "settings.updated",
      entityType: "settings",
      details: { ...next, previousCommissionBps: before[0]?.value ?? null },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved. New commission rates apply to future sales only." };
  });
}
