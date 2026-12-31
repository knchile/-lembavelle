import { describe, expect, it } from "vitest";
import { normalizeProfileUrl } from "@/lib/social-links";

describe("normalizeProfileUrl", () => {
  it("keeps full links", () => {
    expect(normalizeProfileUrl("https://www.facebook.com/charles.mubanga", "facebook")).toBe("https://www.facebook.com/charles.mubanga");
  });
  it("adds https to bare domains", () => {
    expect(normalizeProfileUrl("facebook.com/charles", "facebook")).toBe("https://facebook.com/charles");
    expect(normalizeProfileUrl("www.sstz.co.zm")).toBe("https://www.sstz.co.zm/");
  });
  it("upgrades http to https", () => {
    expect(normalizeProfileUrl("http://example.com/me")).toBe("https://example.com/me");
  });
  it("turns handles into platform links", () => {
    expect(normalizeProfileUrl("@mwansa_reads", "instagram")).toBe("https://www.instagram.com/mwansa_reads");
    expect(normalizeProfileUrl("mwansa", "tiktok")).toBe("https://www.tiktok.com/@mwansa");
    expect(normalizeProfileUrl("@chanda", "x")).toBe("https://x.com/chanda");
  });
  it("allows blank and rejects junk", () => {
    expect(normalizeProfileUrl("   ")).toBe("");
    expect(normalizeProfileUrl("my page")).toBeNull();
    expect(normalizeProfileUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeProfileUrl("justaname")).toBeNull();
  });
});
