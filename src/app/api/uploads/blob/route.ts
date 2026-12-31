import { NextResponse } from "next/server";
import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { verifyPayload } from "@/lib/crypto";
import { AuthError, assertUser } from "@/server/auth";
import { isBlobConfigured } from "@/server/storage";

type Ticket = { k: string; t: string; m: number; scope: "private" | "public"; u: string };

/**
 * Issues presigned Vercel Blob upload URLs for browser uploads.
 *
 * The browser only gets here with a `ticket` that /api/uploads/book-file or
 * /api/uploads/image signed after authorizing the user. The presigned URL is
 * scoped to that exact pathname, content type and maximum size, expires in 15
 * minutes and cannot overwrite an existing blob. Uploaded book files are then
 * checked server-side (size + file signature) by /api/uploads/book-file/complete.
 */
export async function POST(req: Request) {
  try {
    if (!isBlobConfigured()) return NextResponse.json({ error: "Not available." }, { status: 404 });
    const user = await assertUser();
    const body = (await req.json().catch(() => null)) as HandleUploadPresignedBody | null;
    if (!body || body.type !== "blob.generate-presigned-url") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const result = await handleUploadPresigned({
      body,
      request: req,
      getSignedToken: async (pathname, clientPayload) => {
        const ticket = clientPayload ? verifyPayload<Ticket>(clientPayload) : null;
        if (!ticket || ticket.u !== user.id || ticket.k !== pathname) {
          throw new Error("Upload session expired. Please try again.");
        }
        const validUntil = Date.now() + 15 * 60 * 1000;
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          allowedContentTypes: [ticket.t],
          maximumSizeInBytes: ticket.m,
          validUntil,
        });
        return { token, urlOptions: { validUntil, allowOverwrite: false, addRandomSuffix: false } };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("[upload] could not issue storage URL", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
