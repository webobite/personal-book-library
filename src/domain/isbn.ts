/**
 * ISBN handling. Books are stored with a normalised ISBN-13 (digits only) so that
 * "0-306-40615-2", "0306406152" and "978-0-306-40615-7" are all the same book.
 */

export type IsbnResult = { ok: true; isbn13: string } | { ok: false; error: string };

function isbn10CheckValid(isbn: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = isbn[i];
    const value = ch === 'X' ? 10 : Number(ch);
    if (ch === 'X' && i !== 9) return false;
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

function isbn13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

function isbn13CheckValid(isbn: string): boolean {
  return isbn13CheckDigit(isbn.slice(0, 12)) === Number(isbn[12]);
}

/** Removes spaces and hyphens and upper-cases a trailing x. */
export function cleanIsbn(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isbn10To13(isbn10: string): string {
  const first12 = `978${isbn10.slice(0, 9)}`;
  return `${first12}${isbn13CheckDigit(first12)}`;
}

export function normaliseIsbn(raw: string): IsbnResult {
  const isbn = cleanIsbn(raw);
  if (/^\d{9}[\dX]$/.test(isbn)) {
    return isbn10CheckValid(isbn)
      ? { ok: true, isbn13: isbn10To13(isbn) }
      : { ok: false, error: 'This ISBN-10 has an invalid check digit.' };
  }
  if (/^\d{13}$/.test(isbn)) {
    if (!isbn.startsWith('978') && !isbn.startsWith('979')) {
      return { ok: false, error: 'An ISBN-13 starts with 978 or 979.' };
    }
    return isbn13CheckValid(isbn)
      ? { ok: true, isbn13: isbn }
      : { ok: false, error: 'This ISBN-13 has an invalid check digit.' };
  }
  return { ok: false, error: 'An ISBN has 10 or 13 digits.' };
}
