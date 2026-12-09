/** Strip spaces and hyphens and upper-case a trailing "x" so "978-9982-..." and "0-306-40615-x" compare cleanly. */
export function normalizeIsbn(input: string): string {
  return input.replace(/[-\s]/g, "").toUpperCase();
}

/**
 * True when `isbn` (already normalised) is a well-formed ISBN-10 or ISBN-13
 * with a correct check digit. This only proves the number is internally
 * consistent; it does not prove the ISBN was actually issued to this book.
 */
export function isValidIsbn(isbn: string): boolean {
  if (/^\d{9}[\dX]$/.test(isbn)) {
    // ISBN-10: weights 10..1, total must be divisible by 11; "X" = 10 (last digit only).
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const d = isbn[i] === "X" ? 10 : Number(isbn[i]);
      sum += d * (10 - i);
    }
    return sum % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(isbn)) {
    // ISBN-13: alternating weights 1 and 3, total must be divisible by 10.
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
    return sum % 10 === 0;
  }
  return false;
}
