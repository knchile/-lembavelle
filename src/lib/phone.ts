/** Accepts local and international numbers as people type them. */
export const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/;

/**
 * Digits with the country code (e.g. "260971234567"), or null when the country
 * can't be known. Local numbers are only expanded for Zambia: numbers from
 * neighbouring countries look alike, and guessing would reach a stranger.
 */
export function internationalDigits(phone: string, country: string | null = "ZM"): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 8 ? digits : null;
  if (digits.startsWith("00") && digits.length >= 10) return digits.slice(2);
  if (/^260\d{9}$/.test(digits)) return digits;
  if (country === "ZM" && /^0?[79][5-7]\d{7}$/.test(digits)) return `260${digits.slice(-9)}`;
  return null;
}
