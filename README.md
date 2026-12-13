# Bookshelf: a personal book library

A local-first web app for tracking the physical books, eBooks and audiobooks you read, want to read and have finished. Everything is stored in your own browser with IndexedDB. There is no account, no server and no cloud copy.

> Status: in development. Phase 1 (foundation) is done. See `docs/` for the architecture and database design.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build on http://localhost:4173 |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright; run `npx playwright install chromium` once) |
| `npm run lint` / `npm run typecheck` | Static checks |

## Where your data lives (read this)

Your library is saved in this browser, on this device, for this web address only.

- A different browser, device, or address (even `localhost:5173` vs the deployed site) starts with an empty library.
- Clearing site data, or the browser deciding to free up space, deletes it. Safari may clear data for sites you haven't visited for about a week unless the site is added to your home screen.
- Private or incognito windows usually discard everything when closed.

Export a backup regularly (Settings → Export, arriving in Phase 4). It is the only way to move or recover your library.

## Stack

React, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Radix), Dexie.js, Zustand, React Hook Form, Zod, Lucide, Vitest, Playwright. Plus `react-router-dom` (routing), `dexie-react-hooks` (live queries), `sonner` (toasts) and `fake-indexeddb` (tests only).

## License

MIT
