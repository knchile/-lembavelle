import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { formatMoney } from "@/lib/money";
import { LOGO_PNG_B64, SERIF_600_WOFF_B64, SERIF_700_WOFF_B64 } from "./assets";

export type ReceiptData = {
  reference: string;
  paidAt: Date;
  currency: string;
  customer: { name: string; email: string; phone?: string | null };
  payment: {
    method: "mobile_money" | "card";
    operator?: string | null;
    accountNumber?: string | null;
    transactionId?: string | null;
  };
  items: { title: string; author: string; format: "digital" | "physical"; quantity: number; unitMinor: number; lineMinor: number }[];
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  contactEmail: string;
  siteUrl: string;
};

// Brand colours (see globals.css / logo inks).
const C = {
  paper: rgb(254 / 255, 249 / 255, 246 / 255),
  forest: rgb(20 / 255, 39 / 255, 31 / 255),
  ivory: rgb(241 / 255, 235 / 255, 215 / 255),
  gold: rgb(200 / 255, 165 / 255, 90 / 255),
  brown: rgb(60 / 255, 46 / 255, 41 / 255),
  ink: rgb(0.27, 0.27, 0.27),
  soft: rgb(0.45, 0.45, 0.43),
  line: rgb(0.86, 0.83, 0.77),
  green: rgb(0.13, 0.47, 0.29),
};

const b64 = (s: string) => Uint8Array.from(Buffer.from(s, "base64"));

/** Helvetica can only draw WinAnsi characters; swap the common typographic ones and drop the rest. */
export function winAnsi(s: string): string {
  return s
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E\xA0-\xFF•]/g, "?");
}

export function maskAccount(n?: string | null): string | null {
  const d = (n ?? "").replace(/\D/g, "");
  return d.length >= 4 ? `•••• ${d.slice(-4)}` : null;
}

export function paymentLabel(p: ReceiptData["payment"]): string {
  if (p.method === "card") return "Card";
  const op = (p.operator ?? "").toLowerCase();
  if (op.includes("mtn")) return "MTN Mobile Money";
  if (op.includes("airtel")) return "Airtel Money";
  if (op.includes("zamtel")) return "Zamtel Kwacha";
  return "Mobile money";
}

function lusakaDate(d: Date, withTime = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lusaka",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(d) + (withTime ? " (Lusaka)" : "");
}

/** Shrink text with an ellipsis until it fits `maxWidth`. */
function fit(text: string, font: PDFFont, size: number, maxWidth: number) {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

/** Builds an A4 PDF receipt for a paid order. Pure: no database or network access. */
export async function renderReceiptPdf(r: ReceiptData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Lembavelle receipt ${r.reference}`);
  doc.setAuthor("Lembavelle");
  doc.setSubject(`Payment receipt for order ${r.reference}`);
  doc.setCreator("lembavelle.com");
  doc.setProducer("lembavelle.com");
  doc.setCreationDate(r.paidAt);

  const serif = await doc.embedFont(b64(SERIF_700_WOFF_B64), { subset: true });
  const serifMed = await doc.embedFont(b64(SERIF_600_WOFF_B64), { subset: true });
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(b64(LOGO_PNG_B64));

  const page: PDFPage = doc.addPage([595.28, 841.89]); // A4
  const { width: W, height: H } = page.getSize();
  const M = 48; // margin
  const money = (m: number) => winAnsi(formatMoney(m, r.currency));
  const text = (s: string, x: number, y: number, size: number, font: PDFFont = sans, color = C.ink) =>
    page.drawText(font === sans || font === sansBold ? winAnsi(s) : s, { x, y, size, font, color });
  const right = (s: string, xr: number, y: number, size: number, font: PDFFont = sans, color = C.ink) => {
    const t = font === sans || font === sansBold ? winAnsi(s) : s;
    page.drawText(t, { x: xr - font.widthOfTextAtSize(t, size), y, size, font, color });
  };

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.paper });
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: C.forest });

  // Header: logo left, title right.
  const logoW = 170;
  const logoH = (logo.height / logo.width) * logoW;
  page.drawImage(logo, { x: M, y: H - 52 - logoH, width: logoW, height: logoH });
  right("Receipt", W - M, H - 82, 34, serif, C.forest);
  right(`No. ${r.reference}`, W - M, H - 100, 10, sansBold, C.brown);
  right(lusakaDate(r.paidAt), W - M, H - 114, 10, sans, C.soft);

  // PAID badge.
  const badgeW = 62;
  page.drawRectangle({ x: W - M - badgeW, y: H - 146, width: badgeW, height: 20, borderColor: C.green, borderWidth: 1.2, color: rgb(0.93, 0.97, 0.94) });
  const paid = "PAID";
  text(paid, W - M - badgeW / 2 - sansBold.widthOfTextAtSize(paid, 10) / 2, H - 139.5, 10, sansBold, C.green);

  let y = H - 176;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: C.line });

  // Billed to / Payment details.
  y -= 26;
  const col2 = W / 2 + 10;
  const label = (s: string, x: number, yy: number) => text(s.toUpperCase(), x, yy, 7.5, sansBold, C.gold);
  label("Billed to", M, y);
  label("Payment", col2, y);
  y -= 17;
  text(fit(winAnsi(r.customer.name), sansBold, 11, W / 2 - M - 20), M, y, 11, sansBold, C.forest);
  text(fit(winAnsi(paymentLabel(r.payment)), sansBold, 11, W - M - col2), col2, y, 11, sansBold, C.forest);
  y -= 15;
  const left = [r.customer.email, maskAccount(r.customer.phone)].filter(Boolean) as string[];
  const rightRows: [string, string][] = [];
  const acct = maskAccount(r.payment.accountNumber);
  if (acct) rightRows.push(["Account", acct]);
  if (r.payment.transactionId) rightRows.push(["Transaction ID", r.payment.transactionId]);
  rightRows.push(["Paid on", lusakaDate(r.paidAt, true)]);
  const rows = Math.max(left.length, rightRows.length);
  for (let i = 0; i < rows; i++) {
    if (left[i]) text(fit(winAnsi(left[i]), sans, 9.5, W / 2 - M - 20), M, y, 9.5, sans, C.ink);
    if (rightRows[i]) {
      text(`${rightRows[i][0]}:`, col2, y, 9.5, sans, C.soft);
      text(fit(winAnsi(rightRows[i][1]), sans, 9.5, W - M - col2 - 80), col2 + 80, y, 9.5, sans, C.ink);
    }
    y -= 14;
  }

  // Items table.
  y -= 18;
  const cols = { item: M + 12, format: M + 250, qtyR: M + 320, unitR: M + 410, amount: W - M - 12 };
  page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 24, color: C.forest });
  const th = (s: string, x: number, alignRight = false) =>
    alignRight ? right(s.toUpperCase(), x, y, 7.5, sansBold, C.ivory) : text(s.toUpperCase(), x, y, 7.5, sansBold, C.ivory);
  th("Item", cols.item);
  th("Format", cols.format);
  th("Qty", cols.qtyR, true);
  th("Unit price", cols.unitR, true);
  th("Amount", cols.amount, true);
  y -= 30;

  for (const it of r.items) {
    const titleSize = 13;
    page.drawText(fit(it.title, serif, titleSize, cols.format - cols.item - 12), { x: cols.item, y, size: titleSize, font: serif, color: C.forest });
    text(fit(`by ${winAnsi(it.author)}`, sans, 8.5, cols.format - cols.item - 12), cols.item, y - 13, 8.5, sans, C.soft);
    text(it.format === "digital" ? "eBook" : "Print", cols.format, y, 9.5);
    right(String(it.quantity), cols.qtyR, y, 9.5);
    right(money(it.unitMinor), cols.unitR, y, 9.5);
    right(money(it.lineMinor), cols.amount, y, 9.5, sansBold, C.ink);
    y -= 30;
    page.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.5, color: C.line });
  }

  // Totals.
  y -= 8;
  const tl = W - M - 190;
  const totalRow = (l: string, v: string) => {
    text(l, tl, y, 9.5, sans, C.soft);
    right(v, cols.amount, y, 9.5);
    y -= 16;
  };
  totalRow("Subtotal", money(r.subtotalMinor));
  if (r.discountMinor > 0) totalRow("Discount", `-${money(r.discountMinor)}`);
  y -= 2;
  page.drawLine({ start: { x: tl, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 1.2, color: C.gold });
  y -= 10;
  page.drawText("Total paid", { x: tl, y, size: 15, font: serifMed, color: C.forest });
  right(money(r.totalMinor), cols.amount, y + 1, 13, sansBold, C.forest);

  // Where to read.
  const hasEbook = r.items.some((i) => i.format === "digital");
  y -= 48;
  if (hasEbook) {
    const boxH = 54;
    page.drawRectangle({ x: M, y: y - boxH + 14, width: W - 2 * M, height: boxH, color: C.ivory });
    page.drawRectangle({ x: M, y: y - boxH + 14, width: 3, height: boxH, color: C.gold });
    text("Your eBook is ready to read", M + 16, y - 4, 10.5, sansBold, C.forest);
    text(
      `Sign in at ${r.siteUrl.replace(/^https?:\/\//, "")}/library with ${r.customer.email} to read on any device.`,
      M + 16,
      y - 20,
      9,
      sans,
      C.ink,
    );
    y -= boxH + 10;
  }

  // Footer.
  page.drawText("Thank you for supporting African authors.", { x: M, y: 92, size: 14, font: serifMed, color: C.brown });
  page.drawLine({ start: { x: M, y: 80 }, end: { x: W - M, y: 80 }, thickness: 0.6, color: C.line });
  text("This receipt confirms that payment for the order above was received in full. Please keep it for your records.", M, 64, 8, sans, C.soft);
  text(`Questions? ${r.contactEmail}   •   ${r.siteUrl.replace(/^https?:\/\//, "")}`, M, 50, 8, sans, C.soft);
  text("Lembavelle is a product of Ntangi Technologies, Lusaka, Zambia.", M, 36, 8, sans, C.soft);
  page.drawRectangle({ x: 0, y: 0, width: W, height: 6, color: C.gold });

  return doc.save();
}
