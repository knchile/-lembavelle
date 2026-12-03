import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { signPayload } from "@/lib/crypto";
import { AuthError, assertUser, isAdminRole } from "@/server/auth";
import { createPrivateUpload, newPrivateKey, UPLOAD_RULES } from "@/server/storage";
import { rateLimit } from "@/server/rate-limit";

const body = z.object({
  bookId: z.string().uuid(),
  kind: z.enum(["epub", "pdf", "sample"]),
  filename: z.string().min(1).max(255),
  contentType: z.string(),
  size: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const user = await assertUser({ roles: ["author", "admin", "super_admin"], verified: true });
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const { bookId, kind, filename, contentType, size } = parsed.data;

    const [book] = await db.select().from(schema.books).where(eq(schema.books.id, bookId));
    if (!book || (book.authorId !== user.id && !isAdminRole(user.role))) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }
    if (["submitted", "under_review"].includes(book.status) && !isAdminRole(user.role)) {
      return NextResponse.json({ error: "Files cannot be changed while the book is under review." }, { status: 409 });
    }
    const format = kind === "sample" ? (contentType === "application/pdf" ? "pdf" : "epub") : kind;
    const rule = UPLOAD_RULES[format];
    if (!(rule.mimeTypes as readonly string[]).includes(contentType)) {
      return NextResponse.json({ error: `Please upload a ${format.toUpperCase()} file.` }, { status: 400 });
    }
    const maxBytes = kind === "sample" ? 20 * 1024 * 1024 : rule.maxBytes;
    if (size > maxBytes) return NextResponse.json({ error: `File is too large (max ${Math.round(maxBytes / 1048576)} MB).` }, { status: 400 });
    if (!(await rateLimit(`book-upload:${user.id}`, 30, 3600))) return NextResponse.json({ error: "Upload limit reached." }, { status: 429 });

    const key = newPrivateKey(bookId, kind, format);
    const target = await createPrivateUpload(key, contentType, maxBytes, user.id);
    const completeToken = signPayload({ b: bookId, k: kind, f: format, key, n: filename, t: contentType, m: maxBytes, u: user.id }, 3600);
    return NextResponse.json({ ...target, completeToken });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.code === "unverified" ? 403 : 401 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
