import { describe, expect, it } from "vitest";
import { detectBookFormat } from "@/lib/book-format";

describe("detectBookFormat", () => {
  it("accepts books whose type the phone reports generically or not at all", () => {
    expect(detectBookFormat("My Book.epub", "application/octet-stream")).toBe("epub");
    expect(detectBookFormat("My Book.EPUB", "")).toBe("epub");
    expect(detectBookFormat("book.pdf", "application/octet-stream")).toBe("pdf");
  });
  it("uses the reported type when the name has no usable extension", () => {
    expect(detectBookFormat("document", "application/pdf")).toBe("pdf");
    expect(detectBookFormat("1000012345", "application/epub+zip")).toBe("epub");
  });
  it("rejects other files", () => {
    expect(detectBookFormat("book.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBeNull();
    expect(detectBookFormat("book", "application/octet-stream")).toBeNull();
    expect(detectBookFormat("pdf", "")).toBeNull();
  });
});
