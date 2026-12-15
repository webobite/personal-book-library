# Security

## Reporting a problem

Please don't open a public issue for a security problem. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository. Say what you found, how to reproduce it and
what someone could do with it. You'll get a reply as soon as possible.

## How the app is protected

- **Local mode** keeps everything in your browser (IndexedDB). Nothing is sent anywhere.
- **Online mode** uses Supabase. The browser only ever has the public (publishable) key; every table
  has row level security, and the rules are tested on a real Postgres in CI
  (`supabase/tests/security.test.sql`). The build refuses to ship a secret key.
- **The page** has a Content Security Policy: scripts only from this site, network calls only to this
  site, the configured Supabase project and the OpenStreetMap servers the library map uses.
- **Data from elsewhere** (OpenStreetMap names and links, other readers' text) is shown as text, and
  links are only followed when they are plain `http` or `https` addresses.
- **Dependencies and workflows** are checked on every pull request (`npm audit`, dependency review,
  CodeQL), updated by Dependabot, and GitHub Actions are pinned to commit SHAs.

## Known limits

- GitHub Pages can't send HTTP headers, so the Content Security Policy is a `<meta>` tag. That means
  `frame-ancestors` (stopping other sites from framing this one) isn't available.
- Book covers can be any `https` image. Opening a shared list or a message with a cover from another
  site lets that site see your IP address, as with any image on the web.
