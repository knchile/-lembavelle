import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { AUDIO_MAX_BYTES, AUDIO_MIME, looksLikeAudio, titleFromFilename, type AudioFormat } from "@/lib/audio-format";
import { verifyPayload } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { AuthError, assertUser } from "@/server/auth";
import { inspectPrivateObject } from "@/server/storage";

type Token = { b: string; f: AudioFormat; key: string; n: string; u: string; p: "audio" };

/** Check an uploaded chapter (size + first bytes) and add it to the end of the audiobook. */
export async function POST(req: Request) {
  try {
    const user = await assertUser({ verified: true });
    const { token, duration } = (await req.json().catch(() => ({}))) as { token?: string; duration?: number };
    const data = token ? verifyPayload<Token>(token) : null;
    if (!data || data.p !== "audio" || data.u !== user.id) {
      return NextResponse.json({ error: "Upload session expired. Please try again." }, { status: 400 });
    }
    const info = await inspectPrivateObject(data.key);
    if (!info) return NextResponse.json({ error: "Upload not found. Please try again." }, { status: 400 });
    if (info.size === 0 || info.size > AUDIO_MAX_BYTES) return NextResponse.json({ error: "File size is not allowed." }, { status: 400 });
    if (!looksLikeAudio(data.f, info.head)) {
      return NextResponse.json({ error: `${data.n} does not appear to be a valid ${data.f.toUpperCase()} file.` }, { status: 400 });
    }
    const [existing] = await db
      .select({ id: schema.bookAudioTracks.id })
      .from(schema.bookAudioTracks)
      .where(eq(schema.bookAudioTracks.storageKey, data.key));
    if (!existing) {
      await db.insert(schema.bookAudioTracks).values({
        bookId: data.b,
        position: sql`(SELECT coalesce(max(position), 0) + 1 FROM book_audio_tracks WHERE book_id = ${data.b})`,
        title: titleFromFilename(data.n),
        storageKey: data.key,
        mimeType: AUDIO_MIME[data.f],
        sizeBytes: info.size,
        durationSeconds: typeof duration === "number" && duration > 0 && duration < 86400 ? Math.round(duration) : null,
      });
      await audit({ actorId: user.id, action: "book.audio_uploaded", entityType: "book", entityId: data.b, details: { name: data.n, size: info.size } });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("[audio-upload] could not complete", e);
    return NextResponse.json({ error: "We couldn't save the upload. Please try again." }, { status: 500 });
  }
}
