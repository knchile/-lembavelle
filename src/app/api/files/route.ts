import { NextResponse } from "next/server";
import { verifyPayload } from "@/lib/crypto";
import { getCurrentUser } from "@/server/auth";
import { readLocalPrivate } from "@/server/storage";

type Token = { k: string; u: string | null; d: "inline" | "attachment"; f: string; t: string };

/**
 * Local-driver equivalent of an S3 presigned URL. Tokens are short-lived,
 * HMAC-signed and bound to the user they were issued to.
 */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const data = verifyPayload<Token>(token);
  if (!data) return new NextResponse("Link expired", { status: 403 });
  if (data.u) {
    const user = await getCurrentUser();
    if (user?.id !== data.u) return new NextResponse("Forbidden", { status: 403 });
  }
  try {
    const body = await readLocalPrivate(data.k);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "content-type": data.t,
        "content-disposition": `${data.d}; filename="${data.f}"`,
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
