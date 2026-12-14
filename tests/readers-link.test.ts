import { describe, expect, it } from 'vitest';
import { READERS_LIBRARIES, READERS_URL, readersShelfLink } from '@/lib/readers';

describe('Readers of Bengaluru links', () => {
  it('builds the shelf link the city reads', () => {
    expect(readersShelfLink('0123456789abcdef0123456789abcdef')).toBe(`${READERS_URL}?bookshelf=0123456789abcdef0123456789abcdef`);
  });

  it('knows the libraries you can walk into', () => {
    expect(READERS_LIBRARIES.has('state-central-library')).toBe(true);
    expect(READERS_LIBRARIES.has('mythic-society-library')).toBe(false);
  });
});
