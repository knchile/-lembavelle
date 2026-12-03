import { describe, expect, it } from "vitest";
import { isAllowedImageUrl, isPublicImageKey, looksLike } from "@/server/storage";

describe("public image keys (/media)", () => {
  it("allows images in the public image folders", () => {
    expect(isPublicImageKey("covers/abc123_-x.jpg")).toBe(true);
    expect(isPublicImageKey("author_photos/a1.webp")).toBe(true);
    expect(isPublicImageKey("articles/a1.png")).toBe(true);
    expect(isPublicImageKey("banners/a1.jpg")).toBe(true);
  });
  it("never exposes book files or other paths", () => {
    expect(isPublicImageKey("books/123/pdf-abc.pdf")).toBe(false);
    expect(isPublicImageKey("books/123/cover.jpg")).toBe(false);
    expect(isPublicImageKey("covers/../books/x.jpg")).toBe(false);
    expect(isPublicImageKey("covers/sub/x.jpg")).toBe(false);
    expect(isPublicImageKey("private/x.jpg")).toBe(false);
    expect(isPublicImageKey("covers/x.pdf")).toBe(false);
  });
  it("only accepts /media URLs for public image keys", () => {
    expect(isAllowedImageUrl("/media/covers/abc.jpg")).toBe(true);
    expect(isAllowedImageUrl("/media/books/1/pdf-x.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://example.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl(null)).toBe(true);
  });
});

describe("file signatures", () => {
  it("recognises a PDF header", () => {
    expect(looksLike("pdf", Buffer.from("%PDF-1.7\n"))).toBe(true);
    expect(looksLike("pdf", Buffer.from("<html>"))).toBe(false);
  });
});
