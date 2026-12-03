import { NextResponse } from "next/server";
import { verifyPayload } from "@/lib/crypto";
import { getCurrentUser } from "@/server/auth";
import { privateStorageDriver, readBlobStream, readLocalPrivate } from "@/server/storage";

type Token = { k: string; u: string | null; d: "inline" | "attachment"; f: string; t: string };

/**
 * Streams a private book file for the Blob and local drivers (the S3 driver
 * uses presigned URLs instead). Tokens are short-lived, HMAC-signed and bound
 * to the user they were issued to; they are only issued after the access
 * checks in the library/sample/files routes.
 */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const data = verifyPayload<Token>(token);
  if (!data) return new NextResponse("Link expired", { status: 403 });
  if (data.u) {
    const user = await getCurrentUser();
    if (user?.id !== data.u) return new NextResponse("Forbidden", { status: 403 });
  }
  const headers = {
    "content-type": data.t,
    "content-disposition": `${data.d}; filename="${data.f}"`,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "x-robots-tag": "noindex",
  };
  if (privateStorageDriver() === "blob") {
    const file = await readBlobStream(data.k);
    if (!file) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(file.stream, { headers: { ...headers, "content-length": String(file.size) } });
  }
  try {
    const body = await readLocalPrivate(data.k);
    return new NextResponse(new Uint8Array(body), { headers });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
