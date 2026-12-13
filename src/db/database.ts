import Dexie, { type EntityTable } from 'dexie';
import type { Book, BookCover, BookNote, ReadingActivity, SettingRow, SyncMetaRow, SyncShadowRow } from '@/domain/types';

export const DB_NAME = 'personal-book-library';

/**
 * The IndexedDB database.
 *
 * Versioning rules (see docs/database.md):
 *  - Never edit an existing `version(n)` block once it has shipped.
 *  - Each schema change adds `version(n + 1)` with its full store list and,
 *    when rows need reshaping, an `.upgrade(tx => ...)` function.
 *  - Dexie runs upgrades inside a transaction, so a failing upgrade rolls back
 *    and leaves the previous data untouched.
 *  - Every upgrade gets a test that seeds the previous version and opens the new one.
 */
export class LibraryDatabase extends Dexie {
  books!: EntityTable<Book, 'id'>;
  bookNotes!: EntityTable<BookNote, 'id'>;
  readingActivity!: EntityTable<ReadingActivity, 'id'>;
  bookCovers!: EntityTable<BookCover, 'id'>;
  settings!: EntityTable<SettingRow, 'key'>;
  /** Online mode only: the version of each row the account last agreed on. */
  syncShadow!: EntityTable<SyncShadowRow, 'key'>;
  /** Online mode only: which account this browser's library belongs to, and the sync position. */
  syncMeta!: EntityTable<SyncMetaRow, 'key'>;

  constructor(name: string = DB_NAME) {
    super(name);

    this.version(1).stores({
      // `&isbn` is unique. IndexedDB does not index rows where `isbn` is undefined,
      // so books without an ISBN never collide.
      books: 'id, &isbn, status, format, createdAt, updatedAt',
      bookNotes: 'id, bookId, kind, updatedAt',
      readingActivity: 'id, bookId, at, [bookId+at]',
      bookCovers: 'id, bookId',
      settings: 'key',
    });

    // v2: online mode. Two bookkeeping tables; library tables are unchanged, so no upgrade step.
    this.version(2).stores({
      books: 'id, &isbn, status, format, createdAt, updatedAt',
      bookNotes: 'id, bookId, kind, updatedAt',
      readingActivity: 'id, bookId, at, [bookId+at]',
      bookCovers: 'id, bookId',
      settings: 'key',
      syncShadow: 'key, collection',
      syncMeta: 'key',
    });
  }
}

export const db = new LibraryDatabase();

/**
 * When a newer version of the app upgrades the schema in another tab,
 * this tab's connection must close or the upgrade is blocked.
 * The app shell listens for this event and asks the user to reload.
 */
export function onSchemaChangedElsewhere(handler: () => void): () => void {
  const listener = () => {
    db.close();
    handler();
    return false;
  };
  db.on('versionchange', listener);
  return () => db.on('versionchange').unsubscribe(listener);
}
