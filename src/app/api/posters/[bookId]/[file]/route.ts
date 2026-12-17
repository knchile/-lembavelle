import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaffRole } from "@/server/auth";
import { buildPosterPdf, loadLaunchBook, POSTER_FILES, posterFilename, renderPosterPng, type PosterFile } from "@/server/posters";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Launch posters for a book, rendered on demand.
 * - Staff: any book (so editors can preview posters before publishing).
 * - The book's author: only once the book is live.
 * Everyone else gets 404, so the route doesn't reveal which books exist.
 */
export async function GET(_: Request, { params }: { params: Promise<{ bookId: string; file: string }> }) {
  const { bookId, file } = await params;
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!z.string().uuid().safeParse(bookId).success || !POSTER_FILES.includes(file as PosterFile)) return notFound();

  const user = await getCurrentUser();
  if (!user) return notFound();
  const book = await loadLaunchBook(bookId);
  if (!book) return notFound();
  const staff = isStaffRole(user.role);
  if (!staff && !(book.authorId === user.id && book.status === "published")) return notFound();

  let body: Buffer;
  let type: string;
  if (file === "posters.pdf") {
    const [feed, story] = await Promise.all([renderPosterPng(book.data, "feed"), renderPosterPng(book.data, "story")]);
    body = await buildPosterPdf(book.title, feed, story);
    type = "application/pdf";
  } else {
    body = await renderPosterPng(book.data, file === "feed.png" ? "feed" : "story");
    type = "image/png";
  }
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${posterFilename(book.slug, file as PosterFile)}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
