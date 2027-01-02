"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, type ActionState } from "@/lib/action";
import { audit } from "@/server/audit";
import { ADMIN_ROLES, assertUser, AuthError, isAdminRole, type SessionUser } from "@/server/auth";
import { deletePrivateObject } from "@/server/storage";

const uuid = z.string().uuid();

function refresh(bookId: string, slug: string) {
  revalidatePath("/audiobooks");
  revalidatePath(`/books/${slug}`);
  revalidatePath(`/dashboard/books/${bookId}`);
  revalidatePath(`/admin/books/${bookId}`);
}

/** Load a chapter the signed-in author or admin may manage. */
async function managed(fd: FormData): Promise<{ user: SessionUser; track: typeof schema.bookAudioTracks.$inferSelect; slug: string } | string> {
  try {
    const user = await assertUser({ roles: ["author", ...ADMIN_ROLES], verified: true });
    const id = uuid.safeParse(fd.get("trackId"));
    if (!id.success) return "Chapter not found.";
    const [row] = await db
      .select({ track: schema.bookAudioTracks, slug: schema.books.slug, authorId: schema.books.authorId })
      .from(schema.bookAudioTracks)
      .innerJoin(schema.books, eq(schema.books.id, schema.bookAudioTracks.bookId))
      .where(eq(schema.bookAudioTracks.id, id.data));
    if (!row || (row.authorId !== user.id && !isAdminRole(user.role))) return "Chapter not found.";
    return { user, track: row.track, slug: row.slug };
  } catch (e) {
    if (e instanceof AuthError) return e.message;
    throw e;
  }
}

/** Rename a chapter and choose whether it is the free sample. Live chapters can only be changed by an admin. */
export async function saveAudioTrackAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await managed(fd);
  if (typeof m === "string") return fail(m);
  if (m.track.approved && !isAdminRole(m.user.role)) return fail("This chapter is live. Contact us to change it.");
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  if (!title) return fail("Give the chapter a title.");
  const isSample = fd.get("isSample") === "on";
  const position = Math.round(Number(fd.get("position")));
  if (!(position >= 1 && position <= 999)) return fail("Use an order number from 1 to 999.");
  await db.update(schema.bookAudioTracks).set({ title, isSample, position }).where(eq(schema.bookAudioTracks.id, m.track.id));
  await audit({ actorId: m.user.id, action: "book.audio_edited", entityType: "book", entityId: m.track.bookId, details: { title, isSample, position } });
  refresh(m.track.bookId, m.slug);
  return { ok: true, message: "Saved." };
}

export async function deleteAudioTrackAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await managed(fd);
  if (typeof m === "string") return fail(m);
  if (m.track.approved && !isAdminRole(m.user.role)) return fail("This chapter is live. Contact us to remove it.");
  await db.delete(schema.bookAudioTracks).where(eq(schema.bookAudioTracks.id, m.track.id));
  await deletePrivateObject(m.track.storageKey).catch((e) => console.error("[audio] file not deleted", { key: m.track.storageKey, error: String(e) }));
  await audit({ actorId: m.user.id, action: "book.audio_deleted", entityType: "book", entityId: m.track.bookId, details: { title: m.track.title } });
  refresh(m.track.bookId, m.slug);
  return { ok: true, message: "Chapter removed." };
}

/** Make every waiting chapter of a book available to its buyers. */
export async function approveAudiobookAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await assertUser({ roles: ADMIN_ROLES });
    const id = uuid.safeParse(fd.get("bookId"));
    if (!id.success) return fail("Book not found.");
    const [book] = await db.select({ id: schema.books.id, slug: schema.books.slug }).from(schema.books).where(eq(schema.books.id, id.data));
    if (!book) return fail("Book not found.");
    const rows = await db
      .update(schema.bookAudioTracks)
      .set({ approved: true })
      .where(and(eq(schema.bookAudioTracks.bookId, book.id), eq(schema.bookAudioTracks.approved, false)))
      .returning({ id: schema.bookAudioTracks.id });
    if (!rows.length) return fail("There are no chapters waiting for approval.");
    await audit({ actorId: user.id, action: "book.audio_approved", entityType: "book", entityId: book.id, details: { chapters: rows.length } });
    refresh(book.id, book.slug);
    return { ok: true, message: `${rows.length} ${rows.length === 1 ? "chapter is" : "chapters are"} now available to readers.` };
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
}
