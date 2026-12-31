import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getEntitlement } from "@/server/library";
import { signedPrivateUrl } from "@/server/storage";
import { watermarkText } from "@/server/watermark";
import { rateLimit } from "@/server/rate-limit";

/**
 * Issue a short-lived (2 minute) URL for the online reader. Requires a
 * signed-in user with a confirmed purchase. File URLs are never stored
 * client-side or exposed in page HTML.
 */
export async function GET(req: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(bookId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Basic anti-hotlinking: only same-origin fetches.
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await rateLimit(`read:${user.id}`, 120, 3600))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  if (!(await getEntitlement(user, bookId))) return NextResponse.json({ error: "You have not purchased this book." }, { status: 403 });

  const files = await db
    .select()
    .from(schema.bookFiles)
    .where(and(eq(schema.bookFiles.bookId, bookId), eq(schema.bookFiles.pending, false)));
  const file = files.find((f) => f.kind === "epub") ?? files.find((f) => f.kind === "pdf");
  if (!file) return NextResponse.json({ error: "The book file is not available yet." }, { status: 404 });
  const url = await signedPrivateUrl(file.storageKey, {
    userId: user.id,
    ttlSeconds: 120,
    disposition: "inline",
    filename: file.originalName,
    contentType: file.mimeType,
  });
  return NextResponse.json({ url, format: file.kind, watermark: watermarkText(user) }, { headers: { "cache-control": "private, no-store" } });
}
