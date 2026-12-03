import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser, isStaffRole } from "@/server/auth";
import { audit } from "@/server/audit";
import { signedPrivateUrl } from "@/server/storage";

/**
 * Manuscript access for moderation: staff (any book) or the book's own author.
 * Redirects to a 5-minute signed URL bound to the requesting user.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ bookId: string; fileId: string }> }) {
  const { bookId, fileId } = await params;
  const uuidRe = /^[0-9a-f-]{36}$/;
  if (!uuidRe.test(bookId) || !uuidRe.test(fileId)) return new NextResponse("Not found", { status: 404 });
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in required", { status: 401 });
  const [row] = await db
    .select({ file: schema.bookFiles, authorId: schema.books.authorId })
    .from(schema.bookFiles)
    .innerJoin(schema.books, eq(schema.books.id, schema.bookFiles.bookId))
    .where(and(eq(schema.bookFiles.id, fileId), eq(schema.bookFiles.bookId, bookId)));
  if (!row) return new NextResponse("Not found", { status: 404 });
  const staff = isStaffRole(user.role);
  if (!staff && row.authorId !== user.id) return new NextResponse("Forbidden", { status: 403 });
  if (staff && row.authorId !== user.id) {
    await audit({ actorId: user.id, action: "book_file.viewed", entityType: "book", entityId: bookId, details: { fileId, kind: row.file.kind } });
  }
  const url = await signedPrivateUrl(row.file.storageKey, {
    userId: user.id,
    ttlSeconds: 300,
    disposition: "inline",
    filename: row.file.originalName,
    contentType: row.file.mimeType,
  });
  return NextResponse.redirect(new URL(url, _req.url), { status: 302, headers: { "cache-control": "private, no-store" } });
}
