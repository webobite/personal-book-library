// @vitest-environment node
// Node's own Blob survives structured cloning into fake-indexeddb; jsdom's does not.
import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { LibraryDatabase } from '@/db/database';
import { createTestDb, makeBook } from './helpers';

let testDb: LibraryDatabase;

afterEach(async () => {
  await testDb?.delete();
});

describe('LibraryDatabase', () => {
  it('opens at version 2 with the library tables and the two sync tables', async () => {
    testDb = createTestDb();
    await testDb.open();
    expect(testDb.verno).toBe(2);
    expect(testDb.tables.map((t) => t.name).sort()).toEqual(
      ['bookCovers', 'bookNotes', 'books', 'readingActivity', 'settings', 'syncMeta', 'syncShadow'].sort(),
    );
  });

  it('upgrades a version 1 library to version 2 without touching the books', async () => {
    const name = `upgrade-${crypto.randomUUID()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({
      books: 'id, &isbn, status, format, createdAt, updatedAt',
      bookNotes: 'id, bookId, kind, updatedAt',
      readingActivity: 'id, bookId, at, [bookId+at]',
      bookCovers: 'id, bookId',
      settings: 'key',
    });
    const book = makeBook({ title: 'From version 1', isbn: '9780306406157' });
    await v1.table('books').add(book);
    v1.close();

    testDb = new LibraryDatabase(name);
    await testDb.open();
    expect(testDb.verno).toBe(2);
    expect(await testDb.books.get(book.id)).toEqual(book);
    expect(await testDb.syncShadow.count()).toBe(0);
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
