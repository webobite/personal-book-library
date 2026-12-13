import type { LibraryDatabase } from '@/db/database';
import { backupActivitySchema, backupBookSchema, backupNoteSchema } from '@/domain/backup';
import type { Book, BookCover, CoverMimeType, SyncCollection, SyncShadowRow, SyncState } from '@/domain/types';
import { z } from 'zod';

/**
 * Keeps this browser's library and the signed-in account in step.
 *
 * The browser's IndexedDB stays the place every screen reads from, so the app works the same
 * offline. Sync compares each row with a "shadow" copy of the version the account last agreed
 * on: rows whose version moved are sent up, rows whose shadow has no row any more are sent up
 * as deletes, and anything the account changed since the last look is brought down.
 * When both sides changed the same row, the newer change wins.
 *
 * Nothing here knows about Supabase; it talks to a `SyncRemote`, so tests use an in-memory one.
 */

export interface RemoteRecord {
  collection: SyncCollection;
  id: string;
  /** The row as stored in the browser (covers without their image). Empty when deleted. */
  data: Record<string, unknown>;
  /** The row's version: when it was changed on a device. */
  clientUpdatedAt: string;
  deleted: boolean;
  /** Server time of the change; the pull position. */
  updatedAt: string;
}

export type PushRecord = Omit<RemoteRecord, 'updatedAt'>;

export interface PullPage {
  records: RemoteRecord[];
  /** Pass back to get the next page; undefined when there are no more. */
  next?: PullAfter;
}

export interface PullAfter {
  updatedAt: string;
  collection: SyncCollection;
  id: string;
}

export interface SyncRemote {
  /** Records changed after `since` (all when undefined), oldest first. */
  pull(since: string | undefined, after?: PullAfter): Promise<PullPage>;
  /** Saves records. Throws `SyncConflictError` when a record breaks a rule such as one ISBN per library. */
  push(records: PushRecord[]): Promise<void>;
  uploadCover(coverId: string, blob: Blob, mimeType: CoverMimeType): Promise<void>;
  downloadCover(coverId: string): Promise<Blob | undefined>;
}

export class SyncConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncConflictError';
  }
}

export class SyncOwnerError extends Error {
  constructor() {
    super('This browser holds a library that belongs to another account.');
    this.name = 'SyncOwnerError';
  }
}

export interface SyncResult {
  pulled: number;
  pushed: number;
  /** Rows that could not be saved, in words, e.g. a book whose ISBN is already in the account. */
  problems: string[];
}

/** Changes made close together on two devices can reach the server out of order; look back this far. */
export const PULL_OVERLAP_MS = 5 * 60 * 1000;
const PUSH_BATCH = 200;

const coverMetaSchema = z.object({
  id: z.string().min(1).max(100),
  bookId: z.string().min(1).max(100),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  createdAt: z.string().min(1).max(40),
});

const SCHEMAS = {
  books: backupBookSchema,
  bookNotes: backupNoteSchema,
  readingActivity: backupActivitySchema,
  bookCovers: coverMetaSchema,
} as const;

/** Parents before children, so a note never arrives before its book. */
const ORDER: SyncCollection[] = ['books', 'bookCovers', 'bookNotes', 'readingActivity'];

export function shadowKey(collection: SyncCollection, id: string): string {
  return `${collection}:${id}`;
}

/** A row's version. Books and notes change; history entries and covers never do. */
export function versionOf(collection: SyncCollection, row: Record<string, unknown>): string {
  switch (collection) {
    case 'books':
    case 'bookNotes':
      return String(row.updatedAt);
    case 'readingActivity':
      return String(row.at);
    case 'bookCovers':
      return String(row.createdAt);
  }
}

function table(db: LibraryDatabase, collection: SyncCollection) {
  return db[collection] as unknown as import('dexie').Table<Record<string, unknown>, string>;
}

export async function readSyncState(db: LibraryDatabase): Promise<SyncState> {
  return (await db.syncMeta.get('state'))?.value ?? {};
}

export async function writeSyncState(db: LibraryDatabase, patch: Partial<SyncState>): Promise<SyncState> {
  return db.transaction('rw', db.syncMeta, async () => {
    const next = { ...(await readSyncState(db)), ...patch };
    await db.syncMeta.put({ key: 'state', value: next });
    return next;
  });
}

/** Forgets which account the library belongs to and what was synced. The library itself stays. */
export async function forgetSync(db: LibraryDatabase): Promise<void> {
  await db.transaction('rw', [db.syncShadow, db.syncMeta], async () => {
    await db.syncShadow.clear();
    await db.syncMeta.clear();
  });
}

/** Removes the library and the sync bookkeeping from this browser. Settings stay. */
export async function clearLocalLibrary(db: LibraryDatabase): Promise<void> {
  await db.transaction('rw', [db.books, db.bookNotes, db.readingActivity, db.bookCovers, db.syncShadow, db.syncMeta], async () => {
    await Promise.all([db.books, db.bookNotes, db.readingActivity, db.bookCovers, db.syncShadow, db.syncMeta].map((t) => t.clear()));
  });
}

export async function localBookCount(db: LibraryDatabase): Promise<number> {
  return db.books.count();
}

function laterOf(now: string, version: string): string {
  const after = Date.parse(version) + 1;
  return Number.isNaN(after) || now > version ? now : new Date(after).toISOString();
}

function toData(collection: SyncCollection, row: Record<string, unknown>): Record<string, unknown> {
  if (collection !== 'bookCovers') return row;
  const cover = row as unknown as BookCover;
  return { id: cover.id, bookId: cover.bookId, mimeType: cover.mimeType, createdAt: cover.createdAt };
}

/** Deletes a book's notes, history and covers along with it, as the app does. */
async function deleteBookCascade(db: LibraryDatabase, bookId: string): Promise<void> {
  await db.bookNotes.where('bookId').equals(bookId).delete();
  await db.readingActivity.where('bookId').equals(bookId).delete();
  await db.bookCovers.where('bookId').equals(bookId).delete();
  await db.books.delete(bookId);
}

async function applyRemote(db: LibraryDatabase, remote: SyncRemote, records: RemoteRecord[], problems: string[]): Promise<number> {
  let applied = 0;
  // Images are fetched before the write transaction, which may only do IndexedDB work.
  const blobs = new Map<string, Blob>();
  for (const r of records) {
    if (r.collection !== 'bookCovers' || r.deleted) continue;
    if (await db.bookCovers.get(r.id)) continue;
    const blob = await remote.downloadCover(r.id);
    if (blob) blobs.set(r.id, blob);
  }

  const tables = [db.books, db.bookNotes, db.readingActivity, db.bookCovers, db.syncShadow];
  for (const collection of ORDER) {
    const rows = records.filter((r) => r.collection === collection);
    if (!rows.length) continue;
    await db.transaction('rw', tables, async () => {
      for (const r of rows) {
        const key = shadowKey(collection, r.id);
        const t = table(db, collection);
        const local = await t.get(r.id);
        const shadow = await db.syncShadow.get(key);

        if (r.deleted) {
          // A local edit made after the last sync and newer than the delete keeps the row.
          if (local && (!shadow || shadow.version !== versionOf(collection, local)) && versionOf(collection, local) > r.clientUpdatedAt) continue;
          if (local) {
            if (collection === 'books') await deleteBookCascade(db, r.id);
            else await t.delete(r.id);
            applied += 1;
          }
          await db.syncShadow.delete(key);
          continue;
        }

        const parsed = SCHEMAS[collection].safeParse(r.data);
        if (!parsed.success || (parsed.data as { id: string }).id !== r.id) {
          problems.push(`Skipped a ${collection === 'books' ? 'book' : 'record'} from your account that this version of the app can't read.`);
          continue;
        }
        const incoming = parsed.data as Record<string, unknown>;
        const remoteVersion = versionOf(collection, incoming);

        if (!local) {
          // Deleted here and not changed in the account since: the delete is on its way up.
          if (shadow && remoteVersion <= shadow.version) continue;
        } else {
          const localVersion = versionOf(collection, local);
          const dirty = !shadow || shadow.version !== localVersion;
          if (localVersion === remoteVersion) {
            if (dirty) await db.syncShadow.put({ key, collection, id: r.id, version: remoteVersion });
            continue;
          }
          if (dirty && localVersion > remoteVersion) continue; // ours is newer and goes up next
        }

        if (collection !== 'books' && !(await db.books.get(String(incoming.bookId)))) continue; // its book is gone

        if (collection === 'bookCovers') {
          const blob = blobs.get(r.id);
          if (!blob) continue; // image not available yet; tried again next time
          const cover: BookCover = { ...(incoming as unknown as Omit<BookCover, 'blob'>), blob };
          await db.bookCovers.put(cover);
        } else if (collection === 'books') {
          const book = incoming as unknown as Book;
          if (book.isbn) {
            const clash = await db.books.where('isbn').equals(book.isbn).first();
            if (clash && clash.id !== book.id) {
              const clashSynced = await db.syncShadow.get(shadowKey('books', clash.id));
              if (clashSynced) {
                problems.push(`“${book.title}” has the same ISBN as “${clash.title}”, so it wasn't added here.`);
                continue;
              }
              // A copy added on this device before it was synced: keep it, without the ISBN.
              await db.books.put({ ...clash, isbn: undefined, updatedAt: new Date().toISOString() });
              problems.push(`“${clash.title}” was also in your account, so this browser's copy lost its ISBN. You can delete the extra copy.`);
            }
          }
          await db.books.put(book);
        } else {
          await t.put(incoming);
        }
        await db.syncShadow.put({ key, collection, id: r.id, version: remoteVersion });
        applied += 1;
      }
    });
  }
  return applied;
}

async function collectChanges(db: LibraryDatabase, now: string): Promise<{ upserts: PushRecord[]; deletes: PushRecord[]; covers: BookCover[] }> {
  return db.transaction('r', [db.books, db.bookNotes, db.readingActivity, db.bookCovers, db.syncShadow], async () => {
    const shadows = new Map<string, SyncShadowRow>();
    for (const s of await db.syncShadow.toArray()) shadows.set(s.key, s);
    const upserts: PushRecord[] = [];
    const covers: BookCover[] = [];
    for (const collection of ORDER) {
      for (const row of await table(db, collection).toArray()) {
        const id = String(row.id);
        const key = shadowKey(collection, id);
        const version = versionOf(collection, row);
        const shadow = shadows.get(key);
        shadows.delete(key);
        if (shadow?.version === version) continue;
        upserts.push({ collection, id, data: toData(collection, row), clientUpdatedAt: version, deleted: false });
        if (collection === 'bookCovers') covers.push(row as unknown as BookCover);
      }
    }
    // Shadows left over belong to rows deleted in this browser. A delete always counts as newer
    // than the version it removes, even when this device's clock runs behind.
    const deletes: PushRecord[] = [...shadows.values()].map((s) => ({
      collection: s.collection,
      id: s.id,
      data: {},
      clientUpdatedAt: laterOf(now, s.version),
      deleted: true,
    }));
    return { upserts, deletes, covers };
  });
}

async function pushBatch(db: LibraryDatabase, remote: SyncRemote, batch: PushRecord[], problems: string[]): Promise<number> {
  const record = async (rows: PushRecord[]) => {
    await db.transaction('rw', db.syncShadow, async () => {
      for (const r of rows) {
        const key = shadowKey(r.collection, r.id);
        if (r.deleted) await db.syncShadow.delete(key);
        else await db.syncShadow.put({ key, collection: r.collection, id: r.id, version: r.clientUpdatedAt });
      }
    });
  };
  try {
    await remote.push(batch);
    await record(batch);
    return batch.length;
  } catch (error) {
    if (!(error instanceof SyncConflictError)) throw error;
  }
  // One record broke a rule: send them one at a time so the rest still go up.
  let pushed = 0;
  for (const r of batch) {
    try {
      await remote.push([r]);
      await record([r]);
      pushed += 1;
    } catch (error) {
      if (!(error instanceof SyncConflictError)) throw error;
      const title = typeof r.data.title === 'string' ? `“${r.data.title}”` : 'A record';
      problems.push(`${title} couldn't be saved to your account: ${error.message}`);
    }
  }
  return pushed;
}

export interface SyncOptions {
  now?: () => string;
}

/** One full round: bring the account's changes down, then send this browser's up. */
export async function syncOnce(db: LibraryDatabase, remote: SyncRemote, userId: string, options: SyncOptions = {}): Promise<SyncResult> {
  const now = options.now ?? (() => new Date().toISOString());
  const state = await readSyncState(db);
  if (state.ownerId && state.ownerId !== userId) throw new SyncOwnerError();
  if (!state.ownerId) await writeSyncState(db, { ownerId: userId });

  const problems: string[] = [];

  // Pull.
  let pulled = 0;
  const since = state.cursor ? new Date(Date.parse(state.cursor) - PULL_OVERLAP_MS).toISOString() : undefined;
  let cursor = state.cursor;
  let after: PullAfter | undefined;
  do {
    const page = await remote.pull(since, after);
    pulled += await applyRemote(db, remote, page.records, problems);
    for (const r of page.records) if (!cursor || r.updatedAt > cursor) cursor = r.updatedAt;
    after = page.next;
  } while (after);
  if (cursor !== state.cursor) await writeSyncState(db, { cursor });

  // Push.
  const { upserts, deletes, covers } = await collectChanges(db, now());
  for (const c of covers) await remote.uploadCover(c.id, c.blob, c.mimeType);
  let pushed = 0;
  const all = [...upserts, ...deletes];
  for (let i = 0; i < all.length; i += PUSH_BATCH) {
    pushed += await pushBatch(db, remote, all.slice(i, i + PUSH_BATCH), problems);
  }

  await writeSyncState(db, { lastSyncedAt: now() });
  return { pulled, pushed, problems };
}
