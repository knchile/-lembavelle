/**
 * Decimal-safe money helpers. Amounts are integer minor units (e.g. ngwee).
 * Never use floating point for balances; parsing from user input is done on
 * the string representation.
 */
export const SUPPORTED_CURRENCIES = {
  ZMW: { symbol: "K", name: "Zambian Kwacha", decimals: 2, locale: "en-ZM" },
  USD: { symbol: "$", name: "US Dollar", decimals: 2, locale: "en-US" },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;
export const DEFAULT_CURRENCY: CurrencyCode = "ZMW";

export function isCurrency(code: string): code is CurrencyCode {
  return code in SUPPORTED_CURRENCIES;
}

/** Parse "125", "125.5", "1,250.50" into minor units. Returns null if invalid. */
export function parseMoneyToMinor(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input).trim().replace(/,/g, "");
  if (raw === "") return null;
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  return whole * 100 + fraction;
}

/** Minor units to a plain decimal string, e.g. 12550 -> "125.50". */
export function minorToDecimalString(minor: number): string {
  if (!Number.isSafeInteger(minor)) throw new Error("Invalid money amount");
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function formatMoney(minor: number, currency: string = DEFAULT_CURRENCY): string {
  const meta = isCurrency(currency) ? SUPPORTED_CURRENCIES[currency] : null;
  const [whole, frac] = minorToDecimalString(Math.abs(minor)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = minor < 0 ? "-" : "";
  return meta ? `${sign}${meta.symbol}${grouped}.${frac}` : `${sign}${currency} ${grouped}.${frac}`;
}

/**
 * Split a gross amount using a platform commission in basis points
 * (2000 = 20%). The platform share is rounded down so authors are never
 * short-changed; the remainder always goes to the author and the two parts
 * always sum exactly to the gross.
 */
export function splitRevenue(grossMinor: number, commissionBps: number) {
  if (!Number.isSafeInteger(grossMinor) || grossMinor < 0) throw new Error("Invalid gross amount");
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10000) {
    throw new Error("Invalid commission");
  }
  const platform = Math.floor((grossMinor * commissionBps) / 10000);
  return { platformMinor: platform, authorMinor: grossMinor - platform };
}
