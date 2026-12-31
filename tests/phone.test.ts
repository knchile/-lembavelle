import { describe, expect, it } from "vitest";
import { internationalDigits } from "@/lib/phone";

describe("internationalDigits", () => {
  it("expands Zambian numbers", () => {
    for (const n of ["0971 234 567", "971234567", "+260 971 234 567", "260971234567", "00260971234567"]) {
      expect(internationalDigits(n)).toBe("260971234567");
    }
  });
  it("keeps other country codes", () => {
    expect(internationalDigits("+263 77 123 4567", "ZW")).toBe("263771234567");
  });
  it("does not guess the country of a foreign local number", () => {
    expect(internationalDigits("0771234567", "ZW")).toBeNull();
    expect(internationalDigits("12345678")).toBeNull();
  });
});
