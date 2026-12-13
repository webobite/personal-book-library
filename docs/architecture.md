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
| `src/features` | One folder per screen | everything above |

## Decisions

1. **IndexedDB is the single source of truth.** Library data is never copied into Zustand; screens read through live queries, so counts and lists are always computed from the database and update instantly after any write.
2. **Hash routing** (`#/books/123`) so the static build works on any host without server rewrites.
3. **Settings live in IndexedDB** (`settings` table). The theme is mirrored to `localStorage` only so it can be applied before first paint.
4. **Progress percentage is derived**, never stored, so it cannot drift from the current and total values.
5. **One error type.** The data layer converts Dexie and DOM errors to `StorageError` with a `reason` (`quota`, `unavailable`, `duplicate-isbn`, `not-found`, `invalid`, `unknown`); the UI maps reasons to messages.
6. **shadcn/ui components are vendored** in `src/components/ui` (copied source, not a dependency), as shadcn intends.
7. **Notes are plain text** and rendered as text, never HTML.
