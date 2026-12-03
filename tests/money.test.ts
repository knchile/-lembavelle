import { describe, expect, it } from "vitest";
import { formatMoney, minorToDecimalString, parseMoneyToMinor, splitRevenue } from "@/lib/money";

describe("parseMoneyToMinor", () => {
  it.each([
    ["125", 12500],
    ["125.5", 12550],
    ["125.50", 12550],
    ["1,250.05", 125005],
    ["0", 0],
    [" 99.99 ", 9999],
  ])("parses %s", (input, expected) => expect(parseMoneyToMinor(input)).toBe(expected));

  it.each(["", "abc", "-5", "1.234", "1e3", "12.", ".5", null, undefined])("rejects %s", (input) =>
    expect(parseMoneyToMinor(input as string)).toBeNull(),
  );
});

describe("minorToDecimalString / formatMoney", () => {
  it("formats minor units exactly", () => {
    expect(minorToDecimalString(5)).toBe("0.05");
    expect(minorToDecimalString(12550)).toBe("125.50");
    expect(formatMoney(123456789)).toBe("K1,234,567.89");
    expect(formatMoney(-500, "USD")).toBe("-$5.00");
  });
  it("refuses unsafe numbers", () => expect(() => minorToDecimalString(0.5)).toThrow());
});

describe("splitRevenue", () => {
  it("defaults to an 80/20 split", () => {
    expect(splitRevenue(10000, 2000)).toEqual({ platformMinor: 2000, authorMinor: 8000 });
  });
  it("always sums to gross and rounds in the author's favour", () => {
    for (const gross of [1, 3, 99, 333, 12345, 999999]) {
      for (const bps of [0, 1, 1500, 2000, 3333, 10000]) {
        const { platformMinor, authorMinor } = splitRevenue(gross, bps);
        expect(platformMinor + authorMinor).toBe(gross);
        expect(platformMinor).toBeLessThanOrEqual((gross * bps) / 10000);
      }
    }
    expect(splitRevenue(99, 2000)).toEqual({ platformMinor: 19, authorMinor: 80 });
  });
  it("rejects invalid inputs", () => {
    expect(() => splitRevenue(-1, 2000)).toThrow();
    expect(() => splitRevenue(100, 10001)).toThrow();
    expect(() => splitRevenue(1.5, 2000)).toThrow();
  });
});
