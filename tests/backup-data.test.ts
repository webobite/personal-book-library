// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { addBook, getCover, logProgress } from '@/data/books';
import { base64ToBlob, blobToBase64, clearLibrary, exportBackup, importBackup, markBackedUp } from '@/data/backup';
import { clock } from '@/data/clock';
import { addNote } from '@/data/notes';
import { getSettings, setSetting } from '@/data/settings';
import { parseBackup } from '@/domain/backup';
import { bookInputSchema } from '@/domain/book.schema';

let tick = 0;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  tick = 0;
  clock.now = () => new Date(Date.UTC(2026, 11, 13, 12, 0, tick++)).toISOString();
  clock.today = () => '2026-12-13';
});

const bytes = new Uint8Array([137, 80, 78, 71, 0, 255, 1, 2, 3]);

async function seed() {
  const a = await addBook(
    bookInputSchema.parse({ title: 'Make It Stick', authors: ['Peter C. Brown'], format: 'physical', totalPages: 336, status: 'reading', favourite: true, isbn: '9780674729018' }),
    { kind: 'file', blob: new Blob([bytes], { type: 'image/png' }), mimeType: 'image/png' },
  );
  const b = await addBook(
    bookInputSchema.parse({ title: 'Sapiens', authors: ['Yuval Noah Harari'], format: 'audiobook', totalDurationSec: 3600, status: 'want_to_read', favourite: false }),
  );
  await addNote(a.id, { kind: 'quote', text: 'Effort helps.', page: 4 });
  await logProgress(a.id, 40);
  await setSetting('theme', 'dark');
  return { a, b };
}

/** Exports, then round-trips through JSON text the way a real file would. */
async function exportAsFile() {
  const text = JSON.stringify(await exportBackup());
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.backup;
}

describe('base64', () => {
  it('round-trips binary data', async () => {
    const blob = base64ToBlob(await blobToBase64(new Blob([bytes])), 'image/png');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
  });
});

describe('export and import', () => {
  it('restores everything after clearing, including cover images', async () => {
    const { a } = await seed();
    const backup = await exportAsFile();
    expect(backup.data.books).toHaveLength(2);
    expect(backup.data.covers).toHaveLength(1);

    await clearLibrary();
    expect(await db.books.count()).toBe(0);
    expect((await getSettings()).theme).toBe('dark');

    await setSetting('theme', 'light');
    const result = await importBackup(backup, 'replace');
    expect(result).toMatchObject({ added: 2, notes: 1, covers: 1 });
    const restored = await db.books.get(a.id);
    expect(restored?.favourite).toBe(true);
    expect(restored?.cover?.kind).toBe('upload');
    const cover = await getCover(restored!.cover!.kind === 'upload' ? restored!.cover!.coverId : '');
    expect(new Uint8Array(await cover!.blob.arrayBuffer())).toEqual(bytes);
    expect(await db.bookNotes.count()).toBe(1);
    expect(await db.readingActivity.count()).toBe(backup.data.activity.length);
    expect(backup.data.activity.length).toBeGreaterThan(0);
    expect((await getSettings()).theme).toBe('dark');
  });

  it('merges without duplicating books already in the library', async () => {
    const { b } = await seed();
    const backup = await exportAsFile();
    await db.books.delete(b.id);

    const result = await importBackup(backup, 'merge');
    expect(result.added).toBe(1);
    expect(result.skipped).toEqual([{ title: 'Make It Stick', reason: 'same-id' }]);
    expect(await db.books.count()).toBe(2);
    expect(await db.bookNotes.count()).toBe(1);
    expect(await db.bookCovers.count()).toBe(1);
  });

  it('merges a backup from another device into a library with different books', async () => {
    await seed();
    const backup = await exportAsFile();
    await clearLibrary();
    await addBook(bookInputSchema.parse({ title: 'Atomic Habits', authors: ['James Clear'], format: 'ebook', totalPages: 320, status: 'reading', favourite: false }));

    const result = await importBackup(backup, 'merge');
    expect(result.added).toBe(2);
    expect(await db.books.count()).toBe(3);
    const withCover = (await db.books.toArray()).find((x) => x.cover?.kind === 'upload');
    const coverId = withCover?.cover?.kind === 'upload' ? withCover.cover.coverId : '';
    expect(await getCover(coverId)).toBeDefined();
  });

  it('replace leaves nothing of the old library behind', async () => {
    await seed();
    const backup = await exportAsFile();
    await addBook(bookInputSchema.parse({ title: 'Extra', authors: ['X'], format: 'physical', totalPages: 10, status: 'reading', favourite: false }));
    await importBackup(backup, 'replace');
    expect((await db.books.toArray()).map((x) => x.title).sort()).toEqual(['Make It Stick', 'Sapiens']);
  });

  it('records when the last backup was made', async () => {
    await markBackedUp();
    expect((await getSettings()).lastBackupAt).toBe('2026-12-13T12:00:00.000Z');
  });
});
