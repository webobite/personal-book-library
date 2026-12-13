import { db } from '@/db/database';
import {
  BACKUP_APP,
  BACKUP_FORMAT_VERSION,
  planMerge,
  type BackupCover,
  type BackupFile,
  type SkipReason,
} from '@/domain/backup';
import type { Book, BookCover, BookNote, ReadingActivity } from '@/domain/types';
import { clock, newId } from './clock';
import { getSettings, setSetting } from './settings';
import { withStorageErrors } from './errors';

const LIBRARY_TABLES = () => [db.books, db.bookNotes, db.readingActivity, db.bookCovers] as const;

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBlob(data: string, mimeType: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

/** Everything in the library as one backup object, covers included as base64. */
export async function exportBackup(): Promise<BackupFile> {
  return withStorageErrors(async () => {
    const [books, notes, activity, coverRows, settings] = await db.transaction('r', [...LIBRARY_TABLES(), db.settings], () =>
      Promise.all([db.books.toArray(), db.bookNotes.toArray(), db.readingActivity.toArray(), db.bookCovers.toArray(), getSettings()]),
    );
    const covers: BackupCover[] = [];
    for (const c of coverRows) {
      covers.push({ id: c.id, bookId: c.bookId, mimeType: c.mimeType, data: await blobToBase64(c.blob), createdAt: c.createdAt });
    }
    return {
      app: BACKUP_APP,
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: clock.now(),
      data: { books, notes, activity, covers, settings: { theme: settings.theme, defaultView: settings.defaultView } },
    } as BackupFile;
  });
}

/** Records a finished export so Settings can show when the last backup was made. */
export async function markBackedUp(): Promise<void> {
  await setSetting('lastBackupAt', clock.now());
}

export type ImportMode = 'merge' | 'replace';

export interface ImportResult {
  added: number;
  skipped: { title: string; reason: SkipReason }[];
  notes: number;
  covers: number;
}

function toCoverRow(c: BackupCover): BookCover {
  return { id: c.id, bookId: c.bookId, mimeType: c.mimeType, blob: base64ToBlob(c.data, c.mimeType), createdAt: c.createdAt };
}

/**
 * Imports a validated backup in one transaction: either all of it lands or none of it does.
 * Merge keeps the current library and adds books it doesn't have. Replace clears the
 * library first and restores the backup exactly (settings for theme and view included).
 */
export async function importBackup(backup: BackupFile, mode: ImportMode): Promise<ImportResult> {
  return withStorageErrors(async () => {
    if (mode === 'replace') {
      // Blobs are decoded before the transaction so it only does IndexedDB work.
      const covers = backup.data.covers.map(toCoverRow);
      await db.transaction('rw', [...LIBRARY_TABLES(), db.settings], async () => {
        await Promise.all(LIBRARY_TABLES().map((t) => t.clear()));
        await db.books.bulkAdd(backup.data.books as Book[]);
        await db.bookNotes.bulkAdd(backup.data.notes as BookNote[]);
        await db.readingActivity.bulkAdd(backup.data.activity as ReadingActivity[]);
        await db.bookCovers.bulkAdd(covers);
        const s = backup.data.settings;
        if (s?.theme) await db.settings.put({ key: 'theme', value: s.theme });
        if (s?.defaultView) await db.settings.put({ key: 'defaultView', value: s.defaultView });
      });
      return { added: backup.data.books.length, skipped: [], notes: backup.data.notes.length, covers: covers.length };
    }

    const existing = await db.books.toArray();
    const plan = planMerge(existing, backup);
    // Child rows get fresh ids so they can never collide with rows already here.
    const coverIdMap = new Map<string, string>();
    const covers = plan.covers.map((c) => {
      const fresh = newId();
      coverIdMap.set(c.id, fresh);
      return toCoverRow({ ...c, id: fresh });
    });
    const books = plan.add.map((b) =>
      b.cover?.kind === 'upload' ? { ...b, cover: { kind: 'upload' as const, coverId: coverIdMap.get(b.cover.coverId) ?? b.cover.coverId } } : b,
    );
    const notes = plan.notes.map((n) => ({ ...n, id: newId() }));
    const activity = plan.activity.map((a) => ({ ...a, id: newId() }));

    await db.transaction('rw', LIBRARY_TABLES(), async () => {
      // Re-check inside the transaction in case another tab added a book meanwhile.
      for (const b of books) {
        if (await db.books.get(b.id)) throw new Error(`“${b.title}” was added while importing. Try the import again.`);
      }
      await db.books.bulkAdd(books);
      await db.bookNotes.bulkAdd(notes);
      await db.readingActivity.bulkAdd(activity);
      await db.bookCovers.bulkAdd(covers);
    });
    return { added: books.length, skipped: plan.skipped, notes: notes.length, covers: covers.length };
  });
}

/** Deletes every book, note, history entry and cover. Settings are kept. */
export async function clearLibrary(): Promise<void> {
  await withStorageErrors(() =>
    db.transaction('rw', LIBRARY_TABLES(), () => Promise.all(LIBRARY_TABLES().map((t) => t.clear()))),
  );
}

export interface StorageInfo {
  usage?: number;
  quota?: number;
  persisted?: boolean;
}

/** What the browser reports about storage. Any part may be unknown. */
export async function getStorageInfo(): Promise<StorageInfo> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const info: StorageInfo = {};
  try {
    if (storage?.estimate) {
      const estimate = await storage.estimate();
      info.usage = estimate.usage;
      info.quota = estimate.quota;
    }
    if (storage?.persisted) info.persisted = await storage.persisted();
  } catch {
    // Some browsers refuse these calls in private windows; leave the values unknown.
  }
  return info;
}

/** Asks the browser not to clear this site's data under storage pressure. Returns the outcome. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
