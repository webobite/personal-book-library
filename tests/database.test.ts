// @vitest-environment node
// Node's own Blob survives structured cloning into fake-indexeddb; jsdom's does not.
import { afterEach, describe, expect, it } from 'vitest';
import type { LibraryDatabase } from '@/db/database';
import { createTestDb, makeBook } from './helpers';

let testDb: LibraryDatabase;

afterEach(async () => {
  await testDb?.delete();
});

describe('LibraryDatabase v1', () => {
  it('opens with the five expected tables', async () => {
    testDb = createTestDb();
    await testDb.open();
    expect(testDb.verno).toBe(1);
    expect(testDb.tables.map((t) => t.name).sort()).toEqual(
      ['bookCovers', 'bookNotes', 'books', 'readingActivity', 'settings'].sort(),
    );
  });

  it('allows many books without an ISBN', async () => {
    testDb = createTestDb();
    await testDb.books.bulkAdd([makeBook(), makeBook(), makeBook()]);
    expect(await testDb.books.count()).toBe(3);
  });

  it('rejects a second book with the same ISBN at the index level', async () => {
    testDb = createTestDb();
    await testDb.books.add(makeBook({ isbn: '9780306406157' }));
    await expect(testDb.books.add(makeBook({ isbn: '9780306406157' }))).rejects.toMatchObject({
      name: 'ConstraintError',
    });
  });

  it('stores and reads back a cover Blob', async () => {
    testDb = createTestDb();
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await testDb.bookCovers.add({
      id: 'c1',
      bookId: 'b1',
      blob,
      mimeType: 'image/png',
      createdAt: new Date().toISOString(),
    });
    const stored = await testDb.bookCovers.get('c1');
    expect(stored?.mimeType).toBe('image/png');
    expect(stored?.blob.size).toBe(3);
  });

  it('keeps data after the database is closed and reopened', async () => {
    testDb = createTestDb();
    const book = makeBook({ title: 'Survives reload' });
    await testDb.books.add(book);
    testDb.close();
    await testDb.open();
    expect((await testDb.books.get(book.id))?.title).toBe('Survives reload');
  });
});
