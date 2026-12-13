import { describe, expect, it } from 'vitest';
import { bookInputSchema, type BookInputRaw } from '@/domain/book.schema';

function raw(overrides: Partial<BookInputRaw> = {}): BookInputRaw {
  return {
    title: 'Make It Stick',
    authors: ['Peter C. Brown', 'Henry L. Roediger III'],
    format: 'physical',
    totalPages: 336,
    status: 'want_to_read',
    favourite: false,
    ...overrides,
  };
}

function errorsFor(input: BookInputRaw): Record<string, string> {
  const result = bookInputSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
}

describe('bookInputSchema', () => {
  it('accepts a valid book with several authors and no ISBN', () => {
    const result = bookInputSchema.parse(raw({ isbn: '' }));
    expect(result.authors).toHaveLength(2);
    expect(result.isbn).toBeUndefined();
  });

  it('requires a title and at least one author', () => {
    const errors = errorsFor(raw({ title: '   ', authors: ['', ' '] }));
    expect(errors.title).toMatch(/title/i);
    expect(errors.authors).toMatch(/author/i);
  });

  it('requires total pages for page-based formats', () => {
    expect(errorsFor(raw({ format: 'ebook', totalPages: undefined })).totalPages).toBeDefined();
  });

  it('requires a duration for audiobooks', () => {
    const errors = errorsFor(raw({ format: 'audiobook', totalPages: undefined }));
    expect(errors.totalDurationSec).toBeDefined();
    expect(errors.totalPages).toBeUndefined();
  });

  it('normalises a valid ISBN and rejects an invalid one', () => {
    expect(bookInputSchema.parse(raw({ isbn: '0-306-40615-2' })).isbn).toBe('9780306406157');
    expect(errorsFor(raw({ isbn: '123' })).isbn).toMatch(/10 or 13/);
  });

  it('rejects a finish date before the start date', () => {
    expect(errorsFor(raw({ startedOn: '2026-12-10', completedOn: '2026-12-01' })).completedOn).toBeDefined();
  });

  it('rejects impossible dates and bad numbers', () => {
    expect(errorsFor(raw({ startedOn: '2026-02-30' })).startedOn).toBeDefined();
    expect(errorsFor(raw({ totalPages: -3 })).totalPages).toBeDefined();
    expect(errorsFor(raw({ totalPages: 12.5 })).totalPages).toBeDefined();
  });
});
