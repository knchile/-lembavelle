import { NextResponse } from "next/server";
import { audioRange } from "@/lib/audio-format";
import { playableTrack } from "@/server/audio";
import { getCurrentUser } from "@/server/auth";
import { readPrivateRange } from "@/server/storage";

export const runtime = "nodejs";

/**
 * Streams one audiobook chapter to someone allowed to hear it. Access is
 * checked on every request, and each reply carries at most 1 MB: the browser
 * asks for the next part as the listener gets there. Phones (iOS especially)
 * only play audio from servers that support byte ranges.
 */
export async function GET(req: Request, { params }: { params: Promise<{ trackId: string }> }) {
  const { trackId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(trackId)) return new NextResponse("Not found", { status: 404 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse("Forbidden", { status: 403 });
  const track = await playableTrack(trackId, await getCurrentUser());
  if (!track) return new NextResponse("Not found", { status: 404 });

  const range = audioRange(req.headers.get("range"), track.sizeBytes);
  if (!range) return new NextResponse(null, { status: 416, headers: { "content-range": `bytes */${track.sizeBytes}` } });
  const body = await readPrivateRange(track.storageKey, range.start, range.end);
  if (!body) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(body, {
    status: 206,
    headers: {
      "content-type": track.mimeType,
      "content-length": String(range.end - range.start + 1),
      "content-range": `bytes ${range.start}-${range.end}/${track.sizeBytes}`,
      "accept-ranges": "bytes",
      "content-disposition": "inline",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex",
    },
  });
}
