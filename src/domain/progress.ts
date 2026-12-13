import { formatDuration } from './duration';
import type { Book, BookFormat } from './types';

export type ProgressUnit = 'page' | 'second';

export function progressUnit(format: BookFormat): ProgressUnit {
  return format === 'audiobook' ? 'second' : 'page';
}

type ProgressFields = Pick<Book, 'format' | 'totalPages' | 'totalDurationSec' | 'currentPage' | 'currentPositionSec'>;

export function progressTotal(book: ProgressFields): number {
  return (progressUnit(book.format) === 'second' ? book.totalDurationSec : book.totalPages) ?? 0;
}

export function progressCurrent(book: ProgressFields): number {
  return progressUnit(book.format) === 'second' ? book.currentPositionSec : book.currentPage;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Pages: current / total × 100. Audiobooks: position / duration × 100.
 * Always between 0 and 100. A book with no total has 0% progress.
 */
export function progressPercent(book: ProgressFields): number {
  const total = progressTotal(book);
  if (!total || total <= 0) return 0;
  return clamp((progressCurrent(book) / total) * 100, 0, 100);
}

/** Whole-number percentage for display; never shows 100 unless finished. */
export function displayPercent(book: ProgressFields): number {
  const pct = progressPercent(book);
  if (pct >= 100) return 100;
  return Math.min(99, Math.round(pct));
}

/** "120 of 336 pages" or "4h 10m of 9h 30m". */
export function progressLabel(book: ProgressFields): string {
  const total = progressTotal(book);
  const current = progressCurrent(book);
  if (progressUnit(book.format) === 'second') return `${formatDuration(current)} of ${formatDuration(total)}`;
  return `${current} of ${total} ${total === 1 ? 'page' : 'pages'}`;
}

export type ProgressCheck = { ok: true; value: number } | { ok: false; error: string };

/** Validates a new progress value against the book's total. Values outside 0..total are rejected. */
export function checkProgressValue(book: ProgressFields, value: number): ProgressCheck {
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a number.' };
  const whole = Math.floor(value);
  if (whole < 0) return { ok: false, error: 'Progress cannot be below zero.' };
  const total = progressTotal(book);
  if (!total) return { ok: false, error: 'Set the book’s total length first.' };
  if (whole > total) {
    return {
      ok: false,
      error:
        progressUnit(book.format) === 'second'
          ? `That is past the end (${formatDuration(total)}).`
          : `That is past the last page (${total}).`,
    };
  }
  return { ok: true, value: whole };
}

/** Returns the fields that hold progress for this format, set to `value`. */
export function progressPatch(format: BookFormat, value: number): Pick<Book, 'currentPage'> | Pick<Book, 'currentPositionSec'> {
  return progressUnit(format) === 'second' ? { currentPositionSec: value } : { currentPage: value };
}
