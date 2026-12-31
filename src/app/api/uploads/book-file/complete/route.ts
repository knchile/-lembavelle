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

    const reject = (error: string) => {
      console.warn("[upload] failed validation", { bookId: data.b, userId: user.id, kind: data.k, error });
      return NextResponse.json({ error }, { status: 400 });
    };

    const info = await inspectPrivateObject(data.key);
    if (!info) return reject("Upload not found. Please try again.");
    if (info.size > data.m || info.size === 0) return reject("File size is not allowed.");
    if (!looksLike(data.f, info.head)) {
      return reject(`This does not appear to be a valid ${data.f.toUpperCase()} file.`);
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
    console.error("[upload] could not complete", e);
    return NextResponse.json({ error: "We couldn't save the upload. Please try again." }, { status: 500 });
  }
}
