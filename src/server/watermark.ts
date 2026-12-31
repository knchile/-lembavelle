import "server-only";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";

/**
 * Buyer watermarks. Every reading copy is marked with who bought it, so a
 * leaked screenshot or file can be traced back to the account it came from.
 * This deters sharing; it can't make copying impossible.
 */

/** "+260 97••••234": enough to identify, without printing the full number. */
export function maskPhone(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (digits.length < 7) return "";
  return `${digits.slice(0, digits.length - 7)}••••${digits.slice(-3)}`;
}

/** "ch••••@gmail.com" */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return "";
  return `${user.slice(0, 2)}••••@${domain}`;
}

export function watermarkText(buyer: { fullName: string; email: string; phone?: string | null }) {
  const contact = maskPhone(buyer.phone) || maskEmail(buyer.email);
  return `Licensed to ${buyer.fullName.trim().slice(0, 60)}${contact ? ` · ${contact}` : ""}`;
}

/** Latin-1 only: the standard PDF fonts can't draw other characters. */
function pdfSafe(text: string) {
  return text.replace(/•/g, "*").replace(/·/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

/**
 * Stamp a PDF: a footer line on every page plus a faint diagonal mark across
 * the middle. Returns the stamped file.
 */
export async function stampPdf(input: Buffer, text: string, orderRef?: string): Promise<Buffer> {
  const doc = await PDFDocument.load(input, { ignoreEncryption: true, updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const mark = pdfSafe(text);
  const footer = pdfSafe(`${text}${orderRef ? ` · Order ${orderRef}` : ""} · Bought on lembavelle.com · Sharing is not permitted`);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const fs = Math.max(6, Math.min(8, width / 80));
    const fw = font.widthOfTextAtSize(footer, fs);
    page.drawText(footer, {
      x: Math.max(8, (width - fw) / 2),
      y: 10,
      size: fs,
      font,
      color: rgb(0.45, 0.45, 0.45),
      opacity: 0.8,
    });
    const big = Math.max(14, Math.min(30, width / 22));
    const bw = font.widthOfTextAtSize(mark, big);
    const angle = Math.atan2(height, width);
    page.drawText(mark, {
      x: width / 2 - (bw / 2) * Math.cos(angle),
      y: height / 2 - (bw / 2) * Math.sin(angle),
      size: big,
      font,
      rotate: degrees((angle * 180) / Math.PI),
      color: rgb(0.5, 0.5, 0.5),
      opacity: 0.2,
    });
  }
  doc.setProducer("Lembavelle");
  return Buffer.from(await doc.save({ useObjectStreams: true }));
}
