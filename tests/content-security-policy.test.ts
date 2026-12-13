import { describe, expect, it } from 'vitest';
import { OVERPASS_ENDPOINTS } from '@/data/library-refresh';
import config from '../vite.config.ts?raw';

// The built page's Content Security Policy (vite.config.ts) blocks calls to hosts it doesn't list.
// When a feature adds a host, this test fails until the host is added to CONNECT_HOSTS there.
describe('content security policy', () => {
  const listed = config.match(/const CONNECT_HOSTS = \[([^\]]*)\]/)?.[1] ?? '';

  it('allows every OpenStreetMap server the library refresh uses', () => {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      expect(listed, `add ${new URL(endpoint).origin} to CONNECT_HOSTS in vite.config.ts`).toContain(`'${new URL(endpoint).origin}'`);
    }
  });
});
