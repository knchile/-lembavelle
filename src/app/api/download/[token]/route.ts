import { NextResponse } from "next/server";
import { consumeLinkDownload, getDownloadEntry, readDownloadToken } from "@/server/download-links";
import { signedPrivateUrl } from "@/server/storage";
import { audit } from "@/server/audit";

/**
 * Download through an emailed link. POST only (the button on /download/[token]),
 * so mail scanners that prefetch links never use up a buyer's downloads.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const back = (reason: string) => NextResponse.redirect(new URL(`/download/${token}?e=${reason}`, req.url), 303);

  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse("Forbidden", { status: 403 });

  const link = readDownloadToken(token);
  if (!link) return new NextResponse("Invalid link", { status: 404 });
  if (link.expired) return back("expired");

  const entry = await getDownloadEntry(link.entryId);
  if (!entry || entry.revokedAt) return back("revoked");
  if (!entry.allowDownload) return back("disabled");

  const form = await req.formData().catch(() => null);
  const wanted = form?.get("format");
  const file = entry.files.find((f) => f.kind === wanted) ?? entry.files[0];
  if (!file) return back("missing");

  const count = await consumeLinkDownload(entry.entryId);
  if (count === null) return back("limit");
  await audit({
    actorId: null,
    action: "library.link_download",
    entityType: "book",
    entityId: entry.bookId,
    details: { entryId: entry.entryId, count, format: file.kind },
  });

  const safeTitle = entry.title.replace(/[^\w\- ]+/g, "").trim() || "book";
  const url = await signedPrivateUrl(file.storageKey, {
    userId: null,
    ttlSeconds: 300,
    disposition: "attachment",
    filename: `${safeTitle}.${file.kind}`,
    contentType: file.mimeType,
  });
  return NextResponse.redirect(new URL(url, req.url), 303);
}
