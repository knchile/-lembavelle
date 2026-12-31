import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getEntitlement } from "@/server/library";
import { getSetting } from "@/server/settings";
import { readPrivateObject, signedPrivateUrl, writePrivateObject } from "@/server/storage";
import { stampPdf, watermarkText } from "@/server/watermark";
import { audit } from "@/server/audit";

/** Download a purchased book (counted, limited, 5-minute signed link). POST only. */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/sign-in?next=/library`, req.url), 303);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse("Forbidden", { status: 403 });
  const entitlement = /^[0-9a-f-]{36}$/.test(bookId) ? await getEntitlement(user, bookId) : null;
  if (!entitlement) return new NextResponse("You have not purchased this book.", { status: 403 });
  const [book] = await db.select().from(schema.books).where(eq(schema.books.id, bookId));
  if (!book?.allowDownload) return new NextResponse("The author has not enabled downloads for this title.", { status: 403 });

  const form = await req.formData().catch(() => null);
  const kind = form?.get("format") === "pdf" ? "pdf" : "epub";
  const files = await db
    .select()
    .from(schema.bookFiles)
    .where(and(eq(schema.bookFiles.bookId, bookId), eq(schema.bookFiles.pending, false)));
  const file = files.find((f) => f.kind === kind) ?? files.find((f) => f.kind === "epub" || f.kind === "pdf");
  if (!file) return new NextResponse("File not available.", { status: 404 });

  const limit = await getSetting("download_limit");
  const [updated] = await db
    .update(schema.readerLibraries)
    .set({ downloadCount: sql`${schema.readerLibraries.downloadCount} + 1`, lastDownloadAt: new Date() })
    .where(and(eq(schema.readerLibraries.id, entitlement.id), sql`${schema.readerLibraries.downloadCount} < ${limit}`))
    .returning();
  if (!updated) {
    return new NextResponse(`Download limit reached (${limit}). You can still read this book online, or contact support.`, { status: 429 });
  }
  await audit({ actorId: user.id, action: "library.download", entityType: "book", entityId: bookId, details: { count: updated.downloadCount } });
  const safeTitle = book.title.replace(/[^\w\- ]+/g, "").trim() || "book";
  // PDFs are stamped with the buyer's name on every page. The stamped copy is
  // kept per buyer and book, so repeat downloads don't redo the work.
  let key = file.storageKey;
  if (file.kind === "pdf") {
    try {
      const original = await readPrivateObject(file.storageKey);
      if (original) {
        const stamped = await stampPdf(original, watermarkText(user));
        key = `stamped/${bookId}/${user.id}.pdf`;
        await writePrivateObject(key, stamped, "application/pdf");
      }
    } catch (e) {
      key = file.storageKey;
      console.error("[download] watermarking failed; serving the original file", { bookId, error: String(e) });
    }
  }
  const url = await signedPrivateUrl(key, {
    userId: user.id,
    ttlSeconds: 300,
    disposition: "attachment",
    filename: `${safeTitle}.${file.kind}`,
    contentType: file.mimeType,
  });
  return NextResponse.redirect(new URL(url, req.url), 303);
}
