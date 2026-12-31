# Bookshelf: a personal book library

A local-first web app for keeping track of the physical books, eBooks and audiobooks you want to read, are reading and have finished. Everything is stored in your own browser with IndexedDB: no account needed, no tracking. An optional online mode adds sign-in, sync across devices, shareable recommendation lists, community recommendations and messages between readers.

**Live app:** https://webobite.github.io/personal-book-library/

## Features

- **Dashboard:** totals by status, books finished this year, what you're reading with progress, and recently added or updated books.
- **Books:** add, edit and delete physical books, eBooks and audiobooks, with cover upload or image link, genre, ISBN (validated, ISBN-10 or ISBN-13), publisher, description, rating, favourite and a short personal note.
- **Reading status:** Want to Read, Currently Reading, Completed, On Hold, Dropped. Completing a book sets progress to 100% and records the finish date.
- **Progress:** pages for print and eBooks, hours and minutes for audiobooks, always kept between 0 and 100%, with a reading history.
- **Shelves:** grid, list or spine view (books spine-out on a shelf), quick status change from each card, shelves for each main status. Press `/` to jump to search.
- **Search, filter and sort:** search by title, author or ISBN; filter by status, format, genre and favourites; sort by recently added, recently updated, title, author, rating or recently completed.
- **Notes and quotes:** on every book, with an optional page or time, plus a Notes page that searches across all books.
- **Backup and restore:** export everything to a JSON file (cover images included); restore with a validated preview, then merge or replace.
- **Import from Goodreads or StoryGraph:** bring in a library export CSV (titles, authors, ISBNs, ratings, shelves, finish dates) with a preview; books you already have are skipped.
- **Yearly reading goal:** set a number of books in Settings and the dashboard shows how far along you are and whether you're on pace.
- **Bengaluru Libraries (prototype):** a map of libraries in Bengaluru with search and area and type filters, and a page per library with its sources, a list of what no source gave, and personal notes kept in this browser. Real, cited data only. See [Bengaluru library data](docs/bengaluru-libraries.md).
- **Online mode (optional):** sign in with an emailed code to sync your library across devices; curate recommendation lists and share them by link; recommend books to the community; see who's online, offline or disabled; message other readers and send them books. Off unless the site is connected to a Supabase project. See [Online mode](docs/online-mode.md).
- **Settings:** light, dark or system theme, default shelf view, storage use, and clearing all data.
- Works on phones and desktops (bottom bar on phones), keyboard accessible, checked with axe in both themes. See [Design](docs/design.md) for the look and the tokens new screens should use.

## Where your data lives (read this)

Your library is saved in this browser, on this device, for this web address only.

- A different browser, device or address (even `localhost:5173` vs the deployed site) starts with an empty library.
- Clearing site data, or the browser freeing space, deletes it. Safari may clear data for sites you haven't visited for about a week unless the site is added to your home screen.
- Private or incognito windows usually discard everything when closed.

**Export a backup regularly** (Settings → Export backup). It is the only way to move or recover your library. See [Backup and restore](docs/backup-and-restore.md).

## Run it locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright). Run `npx playwright install chromium` once first |
| `npm run test:db` | Online-mode database security tests on a throwaway Postgres (uses `PGHOST` and friends) |
| `npm run lint` / `npm run typecheck` | Static checks |

## Docs

- [Architecture](docs/architecture.md): layers, folder structure and design decisions
- [Database](docs/database.md): IndexedDB tables, indexes and how to change the schema safely
- [Backup and restore](docs/backup-and-restore.md): how to back up, restore and move your library, and the file format
- [Bengaluru library data](docs/bengaluru-libraries.md): where the map data comes from, the no-guessing rule, and how to refresh it from OpenStreetMap
- [Online mode](docs/online-mode.md): setting up Supabase, what is stored where, and how it is protected
- [Building and deploying](docs/deployment.md): build output, GitHub Pages and other hosts

## Tests

- **Unit and integration (Vitest):** ISBN, progress and status rules, form and backup validation, search, filter and sort, dashboard numbers, and the data layer against an in-memory IndexedDB (`fake-indexeddb`).
- **Online mode:** the sync engine against an in-memory fake server (conflicts, deletes, two devices, two accounts on one browser), input checks, and database security tests in Postgres.
- **End to end (Playwright), desktop and phone sizes:** adding, editing and deleting books; progress and completion; validation and duplicate ISBNs; audiobooks; shelf search, filters, sorting and views; notes and quotes; export, clear, merge and replace; accessibility (axe, light and dark) and phone-width layout.

GitHub Actions runs all of it on every push.

## Stack

React, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Radix), Dexie.js, Zustand, React Hook Form, Zod, Lucide, Vitest, Playwright. Plus `react-router-dom` (routing), `dexie-react-hooks` (live queries), `sonner` (toasts), `fake-indexeddb` and `@axe-core/playwright` (tests only).

## Not included (by design)

No online book lookups. Without online mode there is no backend, account or sync. Covers from links load directly from the image's site.

## License

[MIT](LICENSE)

## Working with Claude

This repo follows five Claude Code habits: Opus plans and Sonnet builds, explanations come as HTML animations, verifiers come first, and every pull request gets a second-agent review. The rules are in [CLAUDE.md](CLAUDE.md) and explained in [docs/claude-habits.md](docs/claude-habits.md). Run `./verify.sh` before calling any change done.
