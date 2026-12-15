#!/usr/bin/env node
// Stops a build that would publish a secret Supabase key.
//
// Everything the browser gets is readable by anyone, so only the public key may go into the build:
// a publishable key (sb_publishable_...) or a legacy "anon" JWT. A secret key (sb_secret_...) or a
// legacy "service_role" JWT bypasses row level security and must never ship.
//
// Reads VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY). An empty key is fine: the app then
// builds as the local-only library.

/** Returns why the key must not be published, or null when it is safe. */
export function secretKeyProblem(key) {
  const value = (key ?? '').trim();
  if (!value) return null;
  if (value.startsWith('sb_secret_')) return 'it is a Supabase secret key (sb_secret_...)';
  const parts = value.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload && payload.role && payload.role !== 'anon') return `it is a JWT with role "${payload.role}"`;
    } catch {
      // Not a JWT we can read; nothing more to check.
    }
  }
  return null;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const problem = secretKeyProblem(key);
  if (problem) {
    console.error(`::error::Refusing to build: the Supabase key would be public in the site, and ${problem}. Use the publishable (anon) key.`);
    process.exit(1);
  }
  console.log(key ? 'The Supabase key is a public key.' : 'No Supabase key: building the local-only library.');
}
