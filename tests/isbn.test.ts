import { describe, expect, it } from "vitest";
import { isValidIsbn, normalizeIsbn } from "@/lib/isbn";

describe("isbn", () => {
  it("normalises hyphens, spaces and lower-case x", () => {
    expect(normalizeIsbn("0-306-40615-x ")).toBe("030640615X");
  });

  it("accepts valid ISBN-13 and ISBN-10", () => {
    expect(isValidIsbn("9780306406157")).toBe(true);
    expect(isValidIsbn("9791090636071")).toBe(true);
    expect(isValidIsbn("0306406152")).toBe(true);
    expect(isValidIsbn("080442957X")).toBe(true);
  });

  it("rejects wrong check digits and malformed numbers", () => {
    expect(isValidIsbn("9780306406158")).toBe(false);
    expect(isValidIsbn("0306406153")).toBe(false);
    expect(isValidIsbn("1234567890123")).toBe(false); // not 978/979
    expect(isValidIsbn("X306406152")).toBe(false); // X only allowed last
    expect(isValidIsbn("")).toBe(false);
  });
});
