import { describe, expect, it } from "vitest";
import { adminSaleMessage } from "@/lib/sale-notification";

const base = {
  reference: "LV-20261231-ABCDEF",
  currency: "ZMW",
  totalMinor: 9000,
  platformMinor: 1800,
  authorMinor: 7200,
  customerName: "Test Buyer",
  items: [{ title: "A Book", format: "digital", quantity: 1 }],
};

describe("adminSaleMessage", () => {
  it("shows the total, buyer, books and split, and links to the order", () => {
    const m = adminSaleMessage(base);
    expect(m.title).toBe("New sale: K90.00 (LV-20261231-ABCDEF)");
    expect(m.body).toContain("Test Buyer bought:\n• A Book\n");
    expect(m.body).toContain("Platform commission: K18.00");
    expect(m.body).toContain("Author earnings: K72.00");
    expect(m.body).not.toContain("shipped");
    expect(m.href).toBe("/admin/orders/LV-20261231-ABCDEF");
  });

  it("flags print copies that need shipping and keeps the title within the column limit", () => {
    const m = adminSaleMessage({
      ...base,
      items: [...base.items, { title: "T".repeat(300), format: "physical", quantity: 2 }],
    });
    expect(m.body).toContain("(print) × 2");
    expect(m.body).toContain("needs to be shipped");
    expect(m.title.length).toBeLessThanOrEqual(200);
  });
});
