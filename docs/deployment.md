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

Everything runs in GitHub Actions. Nothing is deployed by hand.

| Workflow | When | What it does |
|---|---|---|
| `ci.yml` | Every pull request and every push to `main` | Type-check, lint, unit tests, build, Playwright tests; `npm audit` and (on pull requests) a review of newly added dependencies; the database security tests on a throwaway Postgres. On `main`, when all of that passes: builds the site, refuses a secret Supabase key, publishes `dist/` to GitHub Pages, then checks that the live page answers and carries its Content Security Policy. |
| `codeql.yml` | Pull requests, pushes to `main`, Mondays | GitHub code scanning of the TypeScript and of the workflows. Results under **Security → Code scanning**. |
| `rollback.yml` | By hand (Actions tab) | Builds an earlier commit from `main` and publishes it, without touching `main`. |
| `refresh-library-data.yml` | By hand | Rebuilds the Bengaluru library data from OpenStreetMap, commits it and starts CI. |

Dependabot (`.github/dependabot.yml`) opens weekly pull requests for npm packages and GitHub Actions, plus security fixes as soon as they are published. Each runs the full CI.

Every workflow starts with read-only access, and only the deploy jobs get Pages permissions. Third-party actions are pinned to commit SHAs.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**. GitHub Pages on a private repository needs a paid GitHub plan; public repositories are free.

The site URL is `https://<owner>.github.io/<repo>/`.

### Settings and variables

No GitHub secrets are needed. Two optional **repository variables** (Settings → Secrets and variables → Actions → Variables) point online mode at a Supabase project; without them the build uses the live site's project:

| Variable | Value |
|---|---|
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_ANON_KEY` | The project's publishable (anon) key. Never the secret or `service_role` key: the build stops if you try. |

### Rolling back

If a deploy breaks the live site: **Actions → Roll back the live site → Run workflow**, paste the SHA of the last good commit on `main`, run it. Then revert or fix the bad change on `main`, because the next push to `main` deploys the latest code again.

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
