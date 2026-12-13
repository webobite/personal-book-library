# Building and deploying

The app is a static site: `npm run build` writes plain HTML, CSS and JavaScript to `dist/`. There is no server code, so any static host works.

## Build

```bash
npm ci
npm run build      # type-checks, then builds to dist/
npm run preview    # serves dist/ at http://localhost:4173 to check it
```

Two choices keep the build portable:

- **Hash routing** (`#/books/123`). Every screen is served by the same `index.html`, so hosts need no rewrite rules and refreshing any page works.
- **Relative asset paths** (`base: './'` in `vite.config.ts`). The site works from a domain root or a sub-path such as `https://user.github.io/personal-book-library/`.

## GitHub Pages (how this repo is deployed)

`.github/workflows/ci.yml` runs type checks, lint, unit tests, the build and the Playwright tests on every push. On a push to `main`, when everything passes, its `deploy` job publishes `dist/` to GitHub Pages.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**. GitHub Pages on a private repository needs a paid GitHub plan; public repositories are free.

The site URL is `https://<owner>.github.io/<repo>/`.

## Other hosts

| Host | Setup |
|---|---|
| Netlify | Build command `npm run build`, publish directory `dist` |
| Vercel | Framework preset Vite, output `dist` |
| Cloudflare Pages | Build command `npm run build`, output `dist` |
| Any web server | Copy the contents of `dist/` |

## Things to know

- **Data does not move with the site.** Each web address has its own browser storage. A library built on `localhost:5173` will not appear on the deployed site, and moving to a new domain starts empty. Use **Settings → Export backup** and restore on the new address.
- **HTTPS** is required for some browser storage features (persistent storage requests). All the hosts above serve HTTPS.
- **Updates**: a new deploy takes effect on the next page load. If a later version changes the database, open tabs are told to reload (see `docs/database.md`).
