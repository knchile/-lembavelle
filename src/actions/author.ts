"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { normalizeProfileUrl, type SocialPlatform } from "@/lib/social-links";
import { db, schema } from "@/db";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { parseMoneyToMinor } from "@/lib/money";
import { isValidIsbn, normalizeIsbn } from "@/lib/isbn";
import { audit } from "@/server/audit";
import { assertUser, AuthError, type SessionUser } from "@/server/auth";
import { requestWithdrawal, WithdrawalError } from "@/server/earnings";
import { notifyAndEmail } from "@/server/notifications";
import { queueLaunchKit } from "@/server/posters";
import { missingBeforePublish, notifyFollowersOfRelease, publishBlockedMessage, uniqueBookSlug } from "@/server/books";
import { getSettings } from "@/server/settings";
import { isAllowedImageUrl } from "@/server/storage";

const CONTENT_FIELDS = [
  "title",
  "subtitle",
  "description",
  "authorName",
  "coverUrl",
  "categoryId",
  "genre",
  "language",
  "isbn",
  "publicationDate",
  "edition",
  "publisherName",
  "pageCount",
  "keywords",
] as const;

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const bookSchema = z.object({
  bookId: z.string().uuid().optional().or(z.literal("")),
  title: z.string().trim().min(1, "A title is required.").max(200),
  subtitle: optionalText(250),
  description: z.string().trim().max(20000).default(""),
  authorName: z.string().trim().min(2, "Enter the author name as it should appear.").max(160),
  coverUrl: optionalText(500),
  categoryId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  genre: optionalText(80),
  language: z.string().trim().min(2).max(40).default("English"),
  isbn: z
    .string()
    .trim()
    .transform(normalizeIsbn)
    .refine((v) => v === "" || /^(\d{9}[\dX]|\d{13})$/.test(v), "ISBN must be 10 or 13 digits.")
    .refine(
      (v) => v === "" || !/^(\d{9}[\dX]|\d{13})$/.test(v) || isValidIsbn(v),
      "This ISBN's check digit doesn't match. Please copy it exactly from your ISBN certificate.",
    )
    .optional()
    .transform((v) => v || null),
  publicationDate: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date.")
    .transform((v) => v || null),
  edition: optionalText(40),
  publisherName: optionalText(160),
  pageCount: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v > 0 && v < 20000), "Enter a valid page count."),
  keywords: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? "")
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 15)
        .map((k) => k.slice(0, 40)),
    ),
  price: z.string().trim().min(1, "Set a price."),
  promoPrice: z.string().trim().optional(),
  physicalAvailable: z.string().optional().transform((v) => v === "on"),
  physicalPrice: z.string().trim().optional(),
  stockQuantity: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(0, Math.floor(Number(v)) || 0) : 0)),
  allowDownload: z.string().optional().transform((v) => v === "on"),
});

async function loadOwnBook(user: SessionUser, bookId: string) {
  const [book] = await db
    .select()
    .from(schema.books)
    .where(and(eq(schema.books.id, bookId), eq(schema.books.authorId, user.id)));
  return book ?? null;
}

export async function saveBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"] });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const parsed = bookSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  const d = parsed.data;

  const priceMinor = parseMoneyToMinor(d.price);
  if (priceMinor === null) return fail("Please correct the highlighted fields.", fd, { price: "Enter a valid price, e.g. 150 or 149.99." });
  const promoMinor = d.promoPrice ? parseMoneyToMinor(d.promoPrice) : null;
  if (d.promoPrice && (promoMinor === null || promoMinor >= priceMinor)) {
    return fail("Please correct the highlighted fields.", fd, { promoPrice: "Promotional price must be lower than the regular price." });
  }
  const physicalMinor = d.physicalPrice ? parseMoneyToMinor(d.physicalPrice) : null;
  if (d.physicalAvailable && (physicalMinor === null || physicalMinor <= 0)) {
    return fail("Please correct the highlighted fields.", fd, { physicalPrice: "Enter a price for the print edition." });
  }
  if (!isAllowedImageUrl(d.coverUrl)) return fail("Please upload the cover using the uploader.", fd, { coverUrl: "Invalid cover image." });
  if (d.categoryId) {
    const [cat] = await db.select({ id: schema.bookCategories.id }).from(schema.bookCategories).where(eq(schema.bookCategories.id, d.categoryId));
    if (!cat) return fail("Please choose a valid category.", fd, { categoryId: "Invalid category." });
  }

  const commerce = {
    priceMinor,
    promoPriceMinor: promoMinor,
    physicalAvailable: d.physicalAvailable,
    physicalPriceMinor: d.physicalAvailable ? physicalMinor : null,
    stockQuantity: d.stockQuantity,
    allowDownload: d.allowDownload,
  };
  const content = {
    title: d.title,
    subtitle: d.subtitle,
    description: d.description,
    authorName: d.authorName,
    coverUrl: d.coverUrl,
    categoryId: d.categoryId,
    genre: d.genre,
    language: d.language,
    isbn: d.isbn,
    publicationDate: d.publicationDate,
    edition: d.edition,
    publisherName: d.publisherName,
    pageCount: d.pageCount,
    keywords: d.keywords,
  };

  if (!d.bookId) {
    const [book] = await db
      .insert(schema.books)
      .values({ authorId: user.id, slug: await uniqueBookSlug(d.title), status: "draft", ...content, ...commerce })
      .returning();
    await audit({ actorId: user.id, action: "book.created", entityType: "book", entityId: book.id });
    return { ok: true, message: "Draft saved.", redirectTo: `/dashboard/books/${book.id}?saved=1` };
  }

  const book = await loadOwnBook(user, d.bookId);
  if (!book) return fail("Book not found.");
  if (book.status === "submitted" || book.status === "under_review") {
    return fail("This book is being reviewed and cannot be edited right now.", fd);
  }

  if (["published", "approved"].includes(book.status) && !d.categoryId) {
    return fail("Please correct the highlighted fields.", fd, { categoryId: "A live book needs a category." });
  }

  if (book.status === "published") {
    // Pricing changes apply immediately; content changes are staged for review.
    const changes: Record<string, unknown> = {};
    for (const f of CONTENT_FIELDS) {
      const next = content[f];
      const prev = book[f];
      if (JSON.stringify(next ?? null) !== JSON.stringify(prev ?? null)) changes[f] = next;
    }
    const existingFiles = Object.fromEntries(
      Object.entries(book.pendingChanges ?? {}).filter(([k]) => k.startsWith("file_")),
    );
    const pending = Object.keys(changes).length || Object.keys(existingFiles).length ? { ...existingFiles, ...changes } : null;
    await db
      .update(schema.books)
      .set({ ...commerce, pendingChanges: pending, pendingChangesAt: pending ? new Date() : null, updatedAt: new Date() })
      .where(eq(schema.books.id, book.id));
    await audit({
      actorId: user.id,
      action: "book.updated_live",
      entityType: "book",
      entityId: book.id,
      details: { priceMinor, promoMinor, stagedFields: Object.keys(changes) },
    });
    revalidatePath(`/books/${book.slug}`);
    return {
      ok: true,
      message: Object.keys(changes).length
        ? "Pricing updated. Your other changes have been sent to our editors and will go live once approved."
        : "Changes saved and live.",
    };
  }

  // Draft / rejected / unpublished / approved: edit freely. Editing an approved
  // book's content returns it to draft so it is reviewed again.
  const contentChanged = CONTENT_FIELDS.some((f) => JSON.stringify(content[f] ?? null) !== JSON.stringify(book[f] ?? null));
  const nextStatus = book.status === "approved" && contentChanged ? "draft" : book.status;
  await db
    .update(schema.books)
    .set({
      ...content,
      ...commerce,
      slug: book.status === "draft" && book.title !== d.title ? await uniqueBookSlug(d.title, book.id) : book.slug,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(schema.books.id, book.id));
  return {
    ok: true,
    message: nextStatus !== book.status ? "Saved. Because the content changed, please submit the book for review again." : "Changes saved.",
  };
}

export async function submitBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"], verified: true });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book) return fail("Book not found.");
  if (!["draft", "rejected", "unpublished"].includes(book.status)) return fail("This book cannot be submitted in its current state.");

  const files = await db
    .select({ kind: schema.bookFiles.kind })
    .from(schema.bookFiles)
    .where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.pending, false)));
  const missing: string[] = [];
  if (book.description.trim().length < 80) missing.push("a description of at least 80 characters");
  if (!book.coverUrl) missing.push("a cover image");
  if (!book.categoryId) missing.push("a category");
  if (!files.some((f) => f.kind === "epub" || f.kind === "pdf")) missing.push("your manuscript (a PDF is enough)");
  if (missing.length) return fail(`Before submitting, please add ${missing.join(", ")}.`);

  await db
    .update(schema.books)
    .set({ status: "submitted", submittedAt: new Date(), rejectionReason: null, updatedAt: new Date() })
    .where(eq(schema.books.id, book.id));
  await audit({ actorId: user.id, action: "book.submitted", entityType: "book", entityId: book.id });
  const staff = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(inArray(schema.users.role, ["admin", "super_admin", "editor"]), eq(schema.users.status, "active")));
  await notifyAndEmail(
    staff.map((s) => ({
        userId: s.id,
        type: "admin.book_submitted",
        title: `New submission: "${book.title}"`,
        body: `${book.authorName} submitted a book for review.`,
        href: `/admin/books/${book.id}`,
      })),
  );
  revalidatePath("/dashboard/books");
  return { ok: true, message: "Submitted for review. We'll notify you as soon as our editors have reviewed it." };
}

export async function publishApprovedBookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"] });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book || book.status !== "approved") return fail("This book isn't ready to publish.");
  const missing = await missingBeforePublish(book);
  if (missing.length) return fail(publishBlockedMessage(missing));
  await db
    .update(schema.books)
    .set({ status: "published", publishedAt: book.publishedAt ?? new Date(), updatedAt: new Date() })
    .where(eq(schema.books.id, book.id));
  await audit({ actorId: user.id, action: "book.published_by_author", entityType: "book", entityId: book.id });
  await notifyFollowersOfRelease(book);
  if (!book.publishedAt) queueLaunchKit(book.id);
  revalidatePath("/dashboard/books");
  revalidatePath(`/dashboard/books/${book.id}`);
  revalidatePath("/");
  return {
    ok: true,
    message: book.publishedAt
      ? "Your book is live in the store."
      : "Your book is live in the store. We're emailing you social media posters to share it.",
  };
}

export async function unpublishOwnBookAction(fd: FormData) {
  const user = await assertUser({ roles: ["author"] });
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book || book.status !== "published") return;
  await db.update(schema.books).set({ status: "unpublished", updatedAt: new Date() }).where(eq(schema.books.id, book.id));
  await audit({ actorId: user.id, action: "book.unpublished_by_author", entityType: "book", entityId: book.id });
  revalidatePath("/dashboard/books");
  revalidatePath("/");
}

export async function withdrawSubmissionAction(fd: FormData) {
  const user = await assertUser({ roles: ["author"] });
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book || book.status !== "submitted") return;
  await db.update(schema.books).set({ status: "draft", updatedAt: new Date() }).where(eq(schema.books.id, book.id));
  revalidatePath(`/dashboard/books/${book.id}`);
}

export async function discardPendingChangesAction(fd: FormData) {
  const user = await assertUser({ roles: ["author"] });
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book) return;
  await db.delete(schema.bookFiles).where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.pending, true)));
  await db.update(schema.books).set({ pendingChanges: null, pendingChangesAt: null }).where(eq(schema.books.id, book.id));
  revalidatePath(`/dashboard/books/${book.id}`);
}

export async function deleteDraftAction(fd: FormData) {
  const user = await assertUser({ roles: ["author"] });
  const book = await loadOwnBook(user, String(fd.get("bookId") ?? ""));
  if (!book || book.status !== "draft" || book.publishedAt) return;
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orderItems)
    .where(eq(schema.orderItems.bookId, book.id));
  if (n > 0) return;
  await db.delete(schema.books).where(eq(schema.books.id, book.id));
  await audit({ actorId: user.id, action: "book.deleted", entityType: "book", entityId: book.id, details: { title: book.title } });
  revalidatePath("/dashboard/books");
}

const urlOrEmpty = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+$/.test(v), "Enter a full URL starting with https://");

/** A profile link field that accepts "facebook.com/name" or "@name" and stores a full https link. */
const profileUrl = (platform?: SocialPlatform) =>
  z
    .string()
    .trim()
    .max(300)
    .transform((v, ctx) => {
      const out = normalizeProfileUrl(v, platform);
      if (out === null) {
        ctx.addIssue({ code: "custom", message: platform ? "Paste your profile link or type your @username." : "Enter a web address, e.g. www.example.com" });
        return z.NEVER;
      }
      return out;
    });

export async function updateAuthorProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"] });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const parsed = z
    .object({
      penName: z.string().trim().max(160),
      introduction: z.string().trim().max(300),
      biography: z.string().trim().max(8000),
      country: z.string().trim().min(2).max(5),
      website: profileUrl(),
      photoUrl: z.string().trim().max(500),
      facebook: profileUrl("facebook"),
      instagram: profileUrl("instagram"),
      x: profileUrl("x"),
      linkedin: profileUrl("linkedin"),
      tiktok: profileUrl("tiktok"),
      youtube: profileUrl("youtube"),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  const d = parsed.data;
  if (!isAllowedImageUrl(d.photoUrl || null)) return fail("Please upload your photo using the uploader.", fd);
  const socialLinks = Object.fromEntries(
    (["facebook", "instagram", "x", "linkedin", "tiktok", "youtube"] as const).filter((k) => d[k]).map((k) => [k, d[k]]),
  );
  const [u] = await db.select({ fullName: schema.users.fullName }).from(schema.users).where(eq(schema.users.id, user.id));
  await db
    .update(schema.authorProfiles)
    .set({
      penName: d.penName || null,
      displayName: d.penName || u.fullName,
      introduction: d.introduction || null,
      biography: d.biography || null,
      country: d.country === "OTHER" ? "ZM" : d.country,
      website: d.website || null,
      photoUrl: d.photoUrl || null,
      socialLinks,
      updatedAt: new Date(),
    })
    .where(eq(schema.authorProfiles.userId, user.id));
  revalidatePath("/authors");
  return { ok: true, message: "Your public profile has been updated." };
}

const payoutSchema = z.discriminatedUnion("payoutMethod", [
  z.object({
    payoutMethod: z.literal("mobile_money"),
    network: z.enum(["MTN", "Airtel", "Zamtel"]),
    accountName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^\+?[\d\s]{9,15}$/, "Enter a valid mobile number."),
  }),
  z.object({
    payoutMethod: z.literal("bank"),
    bankName: z.string().trim().min(2).max(120),
    branch: z.string().trim().max(120).optional().default(""),
    accountName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().regex(/^[\d\s-]{6,30}$/, "Enter a valid account number."),
    swiftCode: z.string().trim().max(20).optional().default(""),
  }),
]);

export async function updatePayoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"] });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const parsed = payoutSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the payout details.", fd, zodErrors(parsed.error));
  const { payoutMethod, ...details } = parsed.data;
  await db
    .update(schema.authorProfiles)
    .set({ payoutMethod, payoutDetails: details as Record<string, string>, updatedAt: new Date() })
    .where(eq(schema.authorProfiles.userId, user.id));
  await audit({ actorId: user.id, action: "author.payout_details_updated", entityType: "user", entityId: user.id });
  return { ok: true, message: "Payout details saved." };
}

export async function requestWithdrawalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let user: SessionUser;
  try {
    user = await assertUser({ roles: ["author"], verified: true });
  } catch (e) {
    return fail((e as AuthError).message);
  }
  const amountMinor = parseMoneyToMinor(String(fd.get("amount") ?? ""));
  if (!amountMinor) return fail("Enter a valid amount.", fd, { amount: "Enter a valid amount." });
  const [profile] = await db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, user.id));
  if (!profile?.payoutMethod || !profile.payoutDetails) return fail("Please add your payout details first.");
  const settings = await getSettings();
  try {
    const w = await requestWithdrawal({
      authorId: user.id,
      amountMinor,
      minMinor: settings.min_withdrawal_minor,
      payoutMethod: profile.payoutMethod,
      payoutDetails: profile.payoutDetails,
    });
    await audit({ actorId: user.id, action: "withdrawal.requested", entityType: "withdrawal", entityId: w.id, details: { amountMinor } });
    const admins = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(inArray(schema.users.role, ["admin", "super_admin"]));
    await notifyAndEmail(
      admins.map((a) => ({
        userId: a.id,
        type: "admin.withdrawal_requested",
        title: "New withdrawal request",
        body: `${profile.displayName} requested a withdrawal.`,
        href: "/admin/withdrawals",
      })),
    );
  } catch (e) {
    if (e instanceof WithdrawalError) return fail(e.message, fd);
    throw e;
  }
  revalidatePath("/dashboard/earnings");
  return { ok: true, message: "Withdrawal requested. You'll be notified once it has been processed." };
}
