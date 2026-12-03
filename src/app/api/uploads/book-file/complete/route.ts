import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { verifyPayload } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { AuthError, assertUser } from "@/server/auth";
import { inspectPrivateObject, looksLike } from "@/server/storage";

type Token = { b: string; k: "epub" | "pdf" | "sample"; f: "epub" | "pdf"; key: string; n: string; t: string; m: number; u: string };

/** Validate an uploaded file (size + magic bytes) and attach it to the book. */
export async function POST(req: Request) {
  try {
    const user = await assertUser({ verified: true });
    const { token } = (await req.json().catch(() => ({}))) as { token?: string };
    const data = token ? verifyPayload<Token>(token) : null;
    if (!data || data.u !== user.id) return NextResponse.json({ error: "Upload session expired. Please try again." }, { status: 400 });

    const info = await inspectPrivateObject(data.key);
    if (!info) return NextResponse.json({ error: "Upload not found. Please try again." }, { status: 400 });
    if (info.size > data.m || info.size === 0) return NextResponse.json({ error: "File size is not allowed." }, { status: 400 });
    if (!looksLike(data.f, info.head)) {
      return NextResponse.json({ error: `This does not appear to be a valid ${data.f.toUpperCase()} file.` }, { status: 400 });
    }

    const [book] = await db.select().from(schema.books).where(eq(schema.books.id, data.b));
    if (!book) return NextResponse.json({ error: "Book not found." }, { status: 404 });
    // Replacement files for a live book are staged until an editor approves them.
    const pending = book.status === "published";
    await db
      .delete(schema.bookFiles)
      .where(and(eq(schema.bookFiles.bookId, book.id), eq(schema.bookFiles.kind, data.k), eq(schema.bookFiles.pending, pending)));
    const [file] = await db
      .insert(schema.bookFiles)
      .values({
        bookId: book.id,
        kind: data.k,
        storageKey: data.key,
        originalName: data.n.slice(0, 255),
        mimeType: data.t,
        sizeBytes: info.size,
        pending,
      })
      .returning();
    if (pending) {
      await db
        .update(schema.books)
        .set({ pendingChangesAt: new Date(), pendingChanges: { ...(book.pendingChanges ?? {}), [`file_${data.k}`]: file.id } })
        .where(eq(schema.books.id, book.id));
    }
    await audit({ actorId: user.id, action: "book.file_uploaded", entityType: "book", entityId: book.id, details: { kind: data.k, size: info.size, pending } });
    return NextResponse.json({ ok: true, file: { id: file.id, kind: file.kind, name: file.originalName, size: file.sizeBytes, pending } });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
