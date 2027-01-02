import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { AUDIO_MAX_BYTES, AUDIO_MIME, detectAudioFormat } from "@/lib/audio-format";
import { signPayload } from "@/lib/crypto";
import { AuthError, assertUser, isAdminRole } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { createPrivateUpload, newPrivateKey } from "@/server/storage";

const body = z.object({ bookId: z.string().uuid(), filename: z.string().min(1).max(255), size: z.number().int().positive() });

/** Start uploading one audiobook chapter. */
export async function POST(req: Request) {
  try {
    const user = await assertUser({ roles: ["author", "admin", "super_admin"], verified: true });
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const { bookId, filename, size } = parsed.data;
    const [book] = await db.select().from(schema.books).where(eq(schema.books.id, bookId));
    if (!book || (book.authorId !== user.id && !isAdminRole(user.role))) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }
    const format = detectAudioFormat(filename);
    if (!format) return NextResponse.json({ error: `${filename}: please upload MP3 or M4A files.` }, { status: 400 });
    if (size > AUDIO_MAX_BYTES) {
      return NextResponse.json({ error: `${filename} is too large (max ${AUDIO_MAX_BYTES / 1048576} MB per chapter).` }, { status: 400 });
    }
    if (!(await rateLimit(`audio-upload:${user.id}`, 200, 3600))) {
      return NextResponse.json({ error: "Upload limit reached. Please try again in an hour." }, { status: 429 });
    }
    const key = newPrivateKey(bookId, "audio", format);
    const contentType = AUDIO_MIME[format];
    const target = await createPrivateUpload(key, contentType, AUDIO_MAX_BYTES, user.id);
    const completeToken = signPayload({ b: bookId, f: format, key, n: filename, u: user.id, p: "audio" }, 3600);
    return NextResponse.json({ ...target, contentType, completeToken });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.code === "unverified" ? 403 : 401 });
    console.error("[audio-upload] could not start", e);
    return NextResponse.json({ error: "We couldn't start the upload. Please try again." }, { status: 500 });
  }
}
