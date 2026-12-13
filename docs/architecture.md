# Architecture

## Layers

| Folder | Responsibility | May import |
|---|---|---|
| `src/domain` | Pure rules and types: validation, ISBN, progress, status transitions, search/filter/sort, backup mapping | nothing app-specific |
| `src/db` | The Dexie database definition and schema versions | `domain` types |
| `src/data` | The data-access layer. The only code that reads or writes IndexedDB. Use-case functions, each one transaction. Throws `StorageError` only. | `db`, `domain` |
| `src/hooks` | Reactive reads (`useLiveQuery`) and small UI hooks | `data`, `domain` |
| `src/stores` | Zustand, UI state only (view mode, search, filters, sort, theme) | `domain` types |
| `src/components` | `ui/` shadcn primitives, `layout/`, `common/`, `book/` building blocks | hooks, stores |
| `src/online` | Optional online mode: Supabase client (loaded only when configured), sign-in session, sync engine, lists, community and chat calls. Throws `OnlineError` only. | `db`, `data`, `domain` |
| `src/features` | One folder per screen | everything above |

## Decisions

1. **IndexedDB is the single source of truth.** Library data is never copied into Zustand; screens read through live queries, so counts and lists are always computed from the database and update instantly after any write.
2. **Hash routing** (`#/books/123`) so the static build works on any host without server rewrites.
3. **Settings live in IndexedDB** (`settings` table). The theme is mirrored to `localStorage` only so it can be applied before first paint.
4. **Progress percentage is derived**, never stored, so it cannot drift from the current and total values.
5. **One error type.** The data layer converts Dexie and DOM errors to `StorageError` with a `reason` (`quota`, `unavailable`, `duplicate-isbn`, `not-found`, `invalid`, `unknown`); the UI maps reasons to messages.
6. **shadcn/ui components are vendored** in `src/components/ui` (copied source, not a dependency), as shadcn intends.
7. **Notes are plain text** and rendered as text, never HTML.
8. **Search, filters and sort run in memory** on the live book list (`domain/library-query.ts`). They are pure functions, so they are unit-tested without a browser, and a personal library of a few thousand books filters instantly. Search ignores case and accents and matches title, any author, or ISBN digits. The current search, filters and sort live in the Zustand UI store for the browser session.
9. **Status shelves** (Currently Reading, Want to Read, Completed) are the same shelf screen with a fixed status, so the status filter is hidden there.
10. **Dashboard numbers are derived** from the book list (`domain/dashboard.ts`), never stored.
11. **Online mode is an add-on, not a rewrite.** IndexedDB stays the source of truth for every screen; `src/online/sync-engine.ts` copies changes to and from the account in the background (see [Online mode](online-mode.md)). Security lives in the database (row-level security and column grants), not in the client.
