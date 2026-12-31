export const BOOK_MIME = { epub: "application/epub+zip", pdf: "application/pdf" } as const;
export type BookFormat = keyof typeof BOOK_MIME;

/**
 * Work out a book file's format from its name, falling back to the type the
 * browser reported. Phones often report EPUBs as "application/octet-stream"
 * (or nothing), so the reported type alone can't be trusted. The file's actual
 * contents are still checked after upload (see `looksLike`).
 */
export function detectBookFormat(filename: string, reportedType = ""): BookFormat | null {
  const ext = /\.([a-z0-9]+)\s*$/i.exec(filename)?.[1]?.toLowerCase();
  if (ext === "epub" || ext === "pdf") return ext;
  const type = reportedType.split(";")[0].trim().toLowerCase();
  if (type === BOOK_MIME.epub) return "epub";
  if (type === BOOK_MIME.pdf) return "pdf";
  return null;
}
