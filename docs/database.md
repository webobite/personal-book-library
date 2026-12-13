# Database

IndexedDB via Dexie, database name `personal-book-library`. Entity types are in `src/domain/types.ts`; the schema is in `src/db/database.ts`.

## Version 1

| Table | Primary key | Indexes | Holds |
|---|---|---|---|
| `books` | `id` (UUID) | `&isbn` (unique), `status`, `format`, `createdAt`, `updatedAt` | Book metadata, status, progress |
| `bookNotes` | `id` | `bookId`, `kind`, `updatedAt` | Notes and quotes |
| `readingActivity` | `id` | `bookId`, `at`, `[bookId+at]` | Progress and status changes |
| `bookCovers` | `id` | `bookId` | Uploaded cover image Blobs |
| `settings` | `key` | | Theme, default view, last backup time |

IndexedDB has no foreign keys. The data layer keeps references valid: deleting a book deletes its notes, activity and cover in the same transaction.

Rows without an ISBN are not entered in the unique `isbn` index, so any number of books may have no ISBN. ISBNs are stored normalised as ISBN-13.

## Version 2

Adds two tables for online mode; nothing else changes and existing data is kept.

| Table | Primary key | Indexes | Holds |
|---|---|---|---|
| `syncShadow` | `key` (`collection:id`) | `collection` | The version of each row last synced with the account, so sync can tell what changed and what was deleted |
| `syncMeta` | `key` | | Which account this browser's library belongs to, and the sync cursor |

The online database (Postgres on Supabase) is described in [Online mode](online-mode.md) and defined in
`supabase/migrations/`.

## Changing the schema

1. Never edit a `version(n)` block that has shipped.
2. Add `this.version(n + 1).stores({...})` with the complete store list.
3. If existing rows need reshaping, add `.upgrade(async (tx) => { ... })`. Dexie runs it in a transaction; if it throws, the database stays at the old version with data intact.
4. Add a test that creates data at version `n`, opens version `n + 1`, and checks the result.
5. If the backup format changes too, bump `formatVersion` and add an upgrade step for older backup files.

Open tabs running an older version receive a `versionchange` event; the app closes its connection and asks the user to reload.
