import { formatMoney } from "./money";

export type SaleSummary = {
  reference: string;
  currency: string;
  totalMinor: number;
  platformMinor: number;
  authorMinor: number;
  customerName: string;
  items: { title: string; format: string; quantity: number }[];
};

/** The "new sale" message sent to the platform's admins when an order is paid. */
export function adminSaleMessage(s: SaleSummary) {
  const books = s.items.map(
    (i) => `• ${i.title}${i.format === "physical" ? " (print)" : ""}${i.quantity > 1 ? ` × ${i.quantity}` : ""}`,
  );
  const toShip = s.items.some((i) => i.format === "physical");
  return {
    type: "admin.sale",
    title: `New sale: ${formatMoney(s.totalMinor, s.currency)} (${s.reference})`,
    body: [
      `${s.customerName} bought:`,
      ...books,
      "",
      `Platform commission: ${formatMoney(s.platformMinor, s.currency)}`,
      `Author earnings: ${formatMoney(s.authorMinor, s.currency)}`,
      ...(toShip ? ["", "This order includes a print book that needs to be shipped."] : []),
    ].join("\n"),
    href: `/admin/orders/${s.reference}`,
  };
}
