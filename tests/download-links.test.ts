import { afterEach, describe, expect, it, vi } from "vitest";
import { signPayload } from "@/lib/crypto";
import { LINK_MAX_DOWNLOADS, LINK_TTL_DAYS, createDownloadToken, readDownloadToken } from "@/server/download-links";

const ENTRY = "3f1c2a9e-8b7d-4c6e-9a1b-2c3d4e5f6a7b";

describe("emailed download links", () => {
  afterEach(() => vi.useRealTimers());

  it("round-trips a library entry id", () => {
    expect(readDownloadToken(createDownloadToken(ENTRY))).toEqual({ entryId: ENTRY, expired: false });
  });

  it("uses the agreed limits", () => {
    expect(LINK_TTL_DAYS).toBe(7);
    expect(LINK_MAX_DOWNLOADS).toBe(3);
  });

  it("reports expiry after 7 days but still identifies the entry (for re-sending)", () => {
    const token = createDownloadToken(ENTRY);
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + (LINK_TTL_DAYS * 86400 + 60) * 1000);
    expect(readDownloadToken(token)).toEqual({ entryId: ENTRY, expired: true });
  });

  it("rejects tampered or foreign tokens", () => {
    const token = createDownloadToken(ENTRY);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ p: "dl", e: "00000000-0000-0000-0000-000000000000", exp: 9e9 })).toString("base64url");
    expect(readDownloadToken(`${forged}.${sig}`)).toBeNull();
    expect(readDownloadToken(`${body}.x${sig}`)).toBeNull();
    expect(readDownloadToken("garbage")).toBeNull();
    // A validly signed token of another kind (e.g. a file token) is not a download link.
    expect(readDownloadToken(signPayload({ k: "books/x.pdf", e: ENTRY }, 60))).toBeNull();
    expect(readDownloadToken(signPayload({ p: "dl", e: "not-a-uuid" }, 60))).toBeNull();
  });
});
