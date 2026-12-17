import "server-only";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { renderEmail, sendEmail, type EmailAttachment } from "@/server/email";
import { getSetting } from "@/server/settings";
import { imageStorageDriver, isAllowedImageUrl, isPublicImageKey, readBlobStream, readLocalPublic } from "@/server/storage";
import * as A from "./assets";
import { imageInfo } from "./image-info";
import { POSTER_SIZE, PosterLayout, posterHook, posterPrice, type PosterData, type PosterFormat } from "./layout";

/**
 * Launch kit: when a book goes live for the first time we render two social
 * posters (square feed post and 9:16 story) plus a PDF with both, and email
 * them to the author and to the site's contact address. Authors and staff can
 * also download the posters at any time from /api/posters/<bookId>/<file>.
 */

const fonts = (() => {
  const f = (b64: string) => Buffer.from(b64, "base64");
  return [
    { name: "Inter", data: f(A.INTER_500_WOFF_B64), weight: 500 as const, style: "normal" as const },
    { name: "Inter", data: f(A.INTER_600_WOFF_B64), weight: 600 as const, style: "normal" as const },
    { name: "Inter", data: f(A.INTER_700_WOFF_B64), weight: 700 as const, style: "normal" as const },
    { name: "Cormorant", data: f(A.SERIF_500_WOFF_B64), weight: 500 as const, style: "normal" as const },
    { name: "Cormorant", data: f(A.SERIF_500_ITALIC_WOFF_B64), weight: 500 as const, style: "italic" as const },
    { name: "Cormorant", data: f(A.SERIF_600_WOFF_B64), weight: 600 as const, style: "normal" as const },
  ];
})();

const LOGO_SRC = `data:image/png;base64,${A.LOGO_LIGHT_PNG_B64}`;
const MAX_COVER_BYTES = 6 * 1024 * 1024;

export type LaunchBook = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  authorId: string;
  authorEmail: string;
  authorFullName: string;
  status: string;
  data: PosterData;
};

async function streamToBuffer(stream: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_COVER_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** Read the cover image's bytes from our own storage (never an arbitrary URL). */
async function loadCover(coverUrl: string | null): Promise<PosterData["cover"]> {
  if (!coverUrl || !isAllowedImageUrl(coverUrl)) return null;
  try {
    let bytes: Buffer | null = null;
    if (coverUrl.startsWith("/media/")) {
      const key = coverUrl.slice("/media/".length);
      if (!isPublicImageKey(key)) return null;
      const driver = imageStorageDriver();
      if (driver === "blob") {
        const file = await readBlobStream(key);
        bytes = file ? await streamToBuffer(file.stream) : null;
      } else if (driver === "local") {
        bytes = await readLocalPublic(key);
      }
    } else {
      // Cloudinary: ask for a JPEG so the renderer never sees an unsupported format.
      const url = coverUrl.replace("/image/upload/", "/image/upload/f_jpg,q_90,w_900/");
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (res.ok) bytes = Buffer.from(await res.arrayBuffer());
    }
    if (!bytes || bytes.length > MAX_COVER_BYTES) return null;
    bytes = await normaliseCover(bytes);
    const info = imageInfo(bytes);
    if (!info || info.mime === "image/webp") return null;
    return { src: `data:${info.mime};base64,${bytes.toString("base64")}`, width: info.width, height: info.height };
  } catch (err) {
    console.error("[posters] could not load cover", err);
    return null;
  }
}

/**
 * The poster renderer reads PNG and JPEG only, so WebP covers are converted,
 * and very large covers are scaled down (faster renders, smaller emails).
 */
async function normaliseCover(bytes: Buffer): Promise<Buffer> {
  const info = imageInfo(bytes);
  if (info && info.mime !== "image/webp" && info.height <= 1400) return bytes;
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(bytes).resize({ height: 1200, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  } catch (err) {
    console.error("[posters] could not convert cover", err);
    return bytes;
  }
}

export async function loadLaunchBook(bookId: string): Promise<LaunchBook | null> {
  const [row] = await db
    .select({
      id: schema.books.id,
      slug: schema.books.slug,
      title: schema.books.title,
      subtitle: schema.books.subtitle,
      description: schema.books.description,
      authorName: schema.books.authorName,
      authorId: schema.books.authorId,
      coverUrl: schema.books.coverUrl,
      genre: schema.books.genre,
      priceMinor: schema.books.priceMinor,
      promoPriceMinor: schema.books.promoPriceMinor,
      status: schema.books.status,
      category: schema.bookCategories.name,
      authorEmail: schema.users.email,
      authorFullName: schema.users.fullName,
    })
    .from(schema.books)
    .innerJoin(schema.users, eq(schema.users.id, schema.books.authorId))
    .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, schema.books.categoryId))
    .where(eq(schema.books.id, bookId));
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    authorName: row.authorName,
    authorId: row.authorId,
    authorEmail: row.authorEmail,
    authorFullName: row.authorFullName,
    status: row.status,
    data: {
      title: row.title,
      authorName: row.authorName,
      genre: row.category ?? row.genre,
      hook: posterHook(row.subtitle, row.description),
      price: posterPrice(row.promoPriceMinor ?? row.priceMinor),
      cover: await loadCover(row.coverUrl),
      logoSrc: LOGO_SRC,
    },
  };
}

export async function renderPosterPng(data: PosterData, format: PosterFormat): Promise<Buffer> {
  const draw = async (d: PosterData) => {
    const res = new ImageResponse(createElement(PosterLayout, { d, format }), { ...POSTER_SIZE[format], fonts });
    return Buffer.from(await res.arrayBuffer());
  };
  try {
    return await draw(data);
  } catch (err) {
    // An image the renderer can't decode shouldn't cost the author their
    // posters: fall back to the typographic cover.
    if (!data.cover) throw err;
    console.error("[posters] render failed with the cover image, retrying without it", err);
    return draw({ ...data, cover: null });
  }
}

/** One PDF with the square poster on page 1 and the story poster on page 2. */
export async function buildPosterPdf(title: string, feed: Buffer, story: Buffer): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${title} - Lembavelle launch posters`);
  pdf.setAuthor("Lembavelle");
  pdf.setCreator("Lembavelle (lembavelle.com)");
  for (const [png, f] of [[feed, "feed"], [story, "story"]] as const) {
    const img = await pdf.embedPng(png);
    // Half the pixel size in points: prints at a sensible size, full resolution kept.
    const w = POSTER_SIZE[f].width / 2;
    const h = POSTER_SIZE[f].height / 2;
    pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return Buffer.from(await pdf.save());
}

export type PosterFile = "feed.png" | "story.png" | "posters.pdf";
export const POSTER_FILES: PosterFile[] = ["feed.png", "story.png", "posters.pdf"];

export function posterFilename(slug: string, file: PosterFile) {
  const base = `${slug.slice(0, 80)}-lembavelle`;
  if (file === "feed.png") return `${base}-post-1080x1080.png`;
  if (file === "story.png") return `${base}-story-1080x1920.png`;
  return `${base}-posters.pdf`;
}

export async function buildLaunchKit(book: LaunchBook): Promise<EmailAttachment[]> {
  const [feed, story] = await Promise.all([renderPosterPng(book.data, "feed"), renderPosterPng(book.data, "story")]);
  const pdf = await buildPosterPdf(book.title, feed, story);
  return [
    { filename: posterFilename(book.slug, "posters.pdf"), content: pdf, contentType: "application/pdf" },
    { filename: posterFilename(book.slug, "feed.png"), content: feed, contentType: "image/png" },
    { filename: posterFilename(book.slug, "story.png"), content: story, contentType: "image/png" },
  ];
}

export function suggestedCaption(book: LaunchBook) {
  const url = `${env.appUrl}/books/${book.slug}`;
  const hook = book.data.hook ? `${book.data.hook}\n\n` : "";
  return `${hook}"${book.title}" by ${book.authorName} is now live on Lembavelle. ${book.data.price === "Free" ? "Read it free" : `${book.data.price}`}, pay with mobile money and read on any device.\n${url}\n\n#Lembavelle #ZambianAuthors #ReadZambian`;
}

/**
 * Render and email the launch kit. With `onlyOnce`, the send is claimed
 * atomically on books.launch_kit_sent_at first, so a double click or a
 * retried request never emails twice. Never throws: a failure here must not
 * affect publishing.
 */
export async function sendLaunchKit(bookId: string, opts: { onlyOnce: boolean }) {
  try {
    if (opts.onlyOnce) {
      const claimed = await db
        .update(schema.books)
        .set({ launchKitSentAt: new Date() })
        .where(and(eq(schema.books.id, bookId), isNull(schema.books.launchKitSentAt)))
        .returning({ id: schema.books.id });
      if (claimed.length === 0) return { sent: false as const, reason: "already-sent" };
    }
    const book = await loadLaunchBook(bookId);
    if (!book || book.status !== "published") return { sent: false as const, reason: "not-published" };

    let attachments: EmailAttachment[] = [];
    try {
      attachments = await buildLaunchKit(book);
    } catch (err) {
      // Still send the "you're live" email; the posters can be downloaded from the dashboard.
      console.error("[posters] could not render launch kit", err);
    }
    const bookUrl = `${env.appUrl}/books/${book.slug}`;
    const dashboardUrl = `${env.appUrl}/dashboard/books/${book.id}`;
    const caption = suggestedCaption(book);
    const attached = attachments.length > 0;

    const authorHtml = renderEmail({
      heading: `"${book.title}" is live. Here are your launch posters`,
      paragraphs: [
        `Congratulations, ${book.authorFullName.split(" ")[0]}! "${book.title}" is now on sale in the Lembavelle bookstore.`,
        attached
          ? "We've made social media posters for you. They're attached: a square post for Facebook and Instagram, a tall story for WhatsApp Status and Instagram Stories, and a PDF with both."
          : "Your social media posters are ready to download from your dashboard.",
        "Share them with your book's link. Readers who see a post from the author are the most likely to buy.",
        `Your book's link: ${bookUrl}`,
        `A caption you can copy: ${caption}`,
      ],
      links: [{ label: "Download posters from your dashboard", href: dashboardUrl }],
      cta: { label: "See your book in the store", href: bookUrl },
    });
    const authorSend = sendEmail({
      to: book.authorEmail,
      subject: `"${book.title}" is live. Your launch posters are inside`,
      html: authorHtml,
      attachments,
    });

    const team = await getSetting("contact_email");
    const teamSend =
      team && team.toLowerCase() !== book.authorEmail.toLowerCase()
        ? sendEmail({
            to: team,
            subject: `New book live: "${book.title}" by ${book.authorName}`,
            html: renderEmail({
              heading: `New book live: "${book.title}"`,
              paragraphs: [
                `"${book.title}" by ${book.authorName} is now live. ${attached ? "Its launch posters are attached and were also sent to the author." : "Its posters could not be rendered automatically; open the admin page to download them."}`,
                `Book link: ${bookUrl}`,
                `Suggested caption: ${caption}`,
              ],
              cta: { label: "Open in admin", href: `${env.appUrl}/admin/books/${book.id}` },
            }),
            attachments,
          })
        : Promise.resolve({ delivered: false });

    const [a, t] = await Promise.all([authorSend, teamSend]);
    return { sent: true as const, attached, author: a.delivered, team: t.delivered };
  } catch (err) {
    console.error("[posters] launch kit failed", err);
    return { sent: false as const, reason: "error" };
  }
}

/** Send the launch kit after the response is returned, so publishing stays fast. */
export function queueLaunchKit(bookId: string) {
  after(() => sendLaunchKit(bookId, { onlyOnce: true }));
}
