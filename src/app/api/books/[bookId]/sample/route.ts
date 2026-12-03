import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { signedPrivateUrl } from "@/server/storage";
import { rateLimit } from "@/server/rate-limit";
import { clientIp } from "@/lib/request";

/** Public preview/sample of a published book (short-lived URL). */
export async function GET(req: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(bookId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await rateLimit(`sample:${await clientIp()}`, 60, 600))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const [book] = await db.select({ status: schema.books.status }).from(schema.books).where(eq(schema.books.id, bookId));
  if (book?.status !== "published") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [file] = await db
    .select()
    .from(schema.bookFiles)
    .where(and(eq(schema.bookFiles.bookId, bookId), eq(schema.bookFiles.kind, "sample"), eq(schema.bookFiles.pending, false)));
  if (!file) return NextResponse.json({ error: "No preview available" }, { status: 404 });
  const user = await getCurrentUser();
  const url = await signedPrivateUrl(file.storageKey, {
    userId: user?.id ?? null,
    ttlSeconds: 120,
    disposition: "inline",
    filename: file.originalName,
    contentType: file.mimeType,
  });
  return NextResponse.json({ url, format: file.mimeType === "application/pdf" ? "pdf" : "epub" }, { headers: { "cache-control": "no-store" } });
}
