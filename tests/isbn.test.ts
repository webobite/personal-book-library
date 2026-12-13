import { describe, expect, it } from 'vitest';
import { isbn10To13, normaliseIsbn } from '@/domain/isbn';

describe('normaliseIsbn', () => {
  it('accepts a hyphenated ISBN-10 and converts it to ISBN-13', () => {
    expect(normaliseIsbn('0-306-40615-2')).toEqual({ ok: true, isbn13: '9780306406157' });
  });

  it('accepts an ISBN-10 ending in X', () => {
    expect(normaliseIsbn('0-8044-2957-x')).toEqual({ ok: true, isbn13: isbn10To13('080442957X') });
  });

  it('treats ISBN-10 and its ISBN-13 as the same book', () => {
    const a = normaliseIsbn('0306406152');
    const b = normaliseIsbn('978 0 306 40615 7');
    expect(a).toEqual(b);
  });

  it('rejects a bad check digit', () => {
    expect(normaliseIsbn('9780306406158')).toMatchObject({ ok: false });
    expect(normaliseIsbn('0306406153')).toMatchObject({ ok: false });
  });

  it('rejects the wrong length and the wrong prefix', () => {
    expect(normaliseIsbn('12345')).toMatchObject({ ok: false });
    expect(normaliseIsbn('1234567890128')).toMatchObject({ ok: false, error: expect.stringMatching(/978 or 979/) });
  });

});
