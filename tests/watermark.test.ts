import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { maskEmail, maskPhone, watermarkText } = await import("@/server/watermark");

describe("buyer watermark", () => {
  it("masks phone numbers but keeps them recognisable", () => {
    expect(maskPhone("+260971234567")).toBe("+26097••••567");
    expect(maskPhone("0971234567")).toBe("097••••567");
    expect(maskPhone("123")).toBe("");
    expect(maskPhone(null)).toBe("");
  });
  it("masks emails", () => {
    expect(maskEmail("chanda@example.com")).toBe("ch••••@example.com");
  });
  it("prefers the phone, falls back to email", () => {
    expect(watermarkText({ fullName: "Chanda Mwale", email: "c@x.com", phone: "+260971234567" })).toBe(
      "Licensed to Chanda Mwale · +26097••••567",
    );
    expect(watermarkText({ fullName: "Chanda Mwale", email: "chanda@x.com" })).toBe("Licensed to Chanda Mwale · ch••••@x.com");
  });
});
