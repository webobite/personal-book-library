import { describe, expect, it } from 'vitest';
import { bookFormResolver, bookToFormValues, emptyFormValues, type BookFormValues } from '@/features/book-form/form-values';
import { makeBook } from './helpers';

async function resolve(values: BookFormValues) {
  return bookFormResolver(values, undefined, { fields: {}, shouldUseNativeValidation: false });
}

describe('book form resolver', () => {
  it('reports required fields on an empty form', async () => {
    const { errors } = await resolve(emptyFormValues());
    expect(errors.title?.message).toBeDefined();
    expect(errors.authors?.message).toBeDefined();
    expect(errors.totalPages?.message).toBeDefined();
  });

  it('converts hours and minutes to seconds for audiobooks and maps its error to the hours field', async () => {
    const base: BookFormValues = { ...emptyFormValues(), title: 'Sapiens', authors: [{ name: 'Yuval Noah Harari' }], format: 'audiobook' };
    expect((await resolve(base)).errors.durationHours?.message).toBeDefined();
    const ok = await resolve({ ...base, durationHours: '15', durationMinutes: '17' });
    expect(ok.errors).toEqual({});
    expect(ok.values).toMatchObject({ totalDurationSec: 15 * 3600 + 17 * 60, totalPages: undefined });
  });

  it('round-trips an existing book', async () => {
    const book = makeBook({
      authors: ['A', 'B'],
      isbn: '9780306406157',
      rating: 4,
      favourite: true,
      startedOn: '2026-12-01',
    });
    const { values, errors } = await resolve(bookToFormValues(book));
    expect(errors).toEqual({});
    expect(values).toMatchObject({ authors: ['A', 'B'], isbn: '9780306406157', rating: 4, favourite: true, startedOn: '2026-12-01' });
  });

  it('treats rating 0 as unrated', async () => {
    const values: BookFormValues = { ...emptyFormValues(), title: 'T', authors: [{ name: 'A' }], totalPages: '10' };
    expect((await resolve(values)).values).toMatchObject({ rating: undefined });
  });
});
