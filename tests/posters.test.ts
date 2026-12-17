import { describe, expect, it } from "vitest";
import { fitInside, imageInfo } from "@/server/posters/image-info";
import { clip, posterHook, posterPrice, storyCoverHeight } from "@/server/posters/text";

describe("poster text helpers", () => {
  it("clips at a word boundary and drops trailing separators", () => {
    expect(clip("Short title", 40)).toBe("Short title");
    expect(clip("Business & Economics · Agriculture and Rural Life", 24)).toBe("Business & Economics…");
    expect(clip("one two three four five six", 15).length).toBeLessThanOrEqual(15);
  });

  it("prefers the subtitle, else the first sentence of the description without Markdown", () => {
    expect(posterHook("Unlocking the power of faith", "Ignored.")).toBe("Unlocking the power of faith");
    expect(posterHook(null, "**Tired** and [anxious](https://x.y)? It's not normal. More text here.")).toBe("Tired and anxious? It's not normal.");
    expect(posterHook("Short", "")).toBeNull();
    expect(posterHook(null, "x".repeat(400))!.length).toBeLessThanOrEqual(120);
  });

  it("formats prices like the posters", () => {
    expect(posterPrice(3000)).toBe("K30");
    expect(posterPrice(5050)).toBe("K50.50");
    expect(posterPrice(123456)).toBe("K1,234.56");
    expect(posterPrice(0)).toBe("Free");
  });

  it("gives the story cover less room when there is more text", () => {
    expect(storyCoverHeight("Own What You Build", "Kusanta Ntangi", null)).toBeGreaterThan(
      storyCoverHeight("x".repeat(80), "y".repeat(40), "z".repeat(130)),
    );
  });
});

describe("imageInfo", () => {
  it("reads PNG dimensions", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(600, 16);
    png.writeUInt32BE(900, 20);
    expect(imageInfo(png)).toEqual({ mime: "image/png", width: 600, height: 900 });
  });

  it("reads JPEG dimensions from the start-of-frame marker", () => {
    // SOI, APP0 (length 4), SOF0 with height 900 and width 600.
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x84, 0x02, 0x58, 0x03]);
    expect(imageInfo(jpg)).toEqual({ mime: "image/jpeg", width: 600, height: 900 });
  });

  it("rejects unknown data", () => {
    expect(imageInfo(Buffer.from("not an image at all, sorry"))).toBeNull();
  });

  it("fits inside a box keeping the aspect ratio", () => {
    expect(fitInside(600, 900, 400, 400)).toEqual({ width: 267, height: 400 });
  });
});
