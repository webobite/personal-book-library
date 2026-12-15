// @vitest-environment node
// Node's own Blob survives structured cloning into fake-indexeddb; jsdom's does not.
import { afterEach, describe, expect, it } from 'vitest';
import type { LibraryDatabase } from '@/db/database';
import type { BookNote, ReadingActivity } from '@/domain/types';
import { SyncOwnerError, clearLocalLibrary, forgetSync, readSyncState, syncOnce } from '@/online/sync-engine';
import { FakeAccount } from './fake-remote';
import { createTestDb, makeBook } from './helpers';

const ALICE = 'user-alice';
const dbs: LibraryDatabase[] = [];

function device(): LibraryDatabase {
  const d = createTestDb();
  dbs.push(d);
  return d;
}

afterEach(async () => {
  await Promise.all(dbs.splice(0).map((d) => d.delete()));
});

let clock = Date.UTC(2026, 11, 14, 8, 0, 0);
function later(): string {
  clock += 60_000;
  return new Date(clock).toISOString();
}

function note(bookId: string, text: string): BookNote {
  const at = later();
  return { id: crypto.randomUUID(), bookId, kind: 'note', text, createdAt: at, updatedAt: at };
}

describe('sync between two devices on one account', () => {
  it('sends a new book up and brings it down on the other device', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ title: 'Dune', updatedAt: later() });
    await phone.books.add(book);

    const up = await syncOnce(phone, account.device(), ALICE);
    expect(up.pushed).toBe(1);
    const down = await syncOnce(laptop, account.device(), ALICE);
    expect(down.pulled).toBe(1);
    expect((await laptop.books.get(book.id))?.title).toBe('Dune');
  });

  it('pages through more changes than fit in one pull', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    await phone.books.bulkAdd(Array.from({ length: 10 }, (_, i) => makeBook({ title: `Book ${i}` })));
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);
    expect(await laptop.books.count()).toBe(10);
  });

  it('a second sync with nothing new sends nothing and changes nothing', async () => {
    const account = new FakeAccount();
    const phone = device();
    await phone.books.add(makeBook());
    await syncOnce(phone, account.device(), ALICE);
    const calls = account.pushCalls;
    const again = await syncOnce(phone, account.device(), ALICE);
    expect(again).toEqual({ pulled: 0, pushed: 0, problems: [] });
    expect(account.pushCalls).toBe(calls);
  });

  it('keeps the newer edit when both devices changed the same book', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ title: 'Original', updatedAt: later() });
    await phone.books.add(book);
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);

    await phone.books.update(book.id, { title: 'Phone edit', updatedAt: later() });
    await laptop.books.update(book.id, { title: 'Laptop edit (newer)', updatedAt: later() });

    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);
    await syncOnce(phone, account.device(), ALICE);

    expect((await phone.books.get(book.id))?.title).toBe('Laptop edit (newer)');
    expect((await laptop.books.get(book.id))?.title).toBe('Laptop edit (newer)');
  });

  it('an older edit sent late does not overwrite a newer one', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ title: 'Original', updatedAt: later() });
    await phone.books.add(book);
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);

    const olderTime = later();
    await laptop.books.update(book.id, { title: 'Newer', updatedAt: later() });
    await syncOnce(laptop, account.device(), ALICE);
    await phone.books.update(book.id, { title: 'Older', updatedAt: olderTime });
    await syncOnce(phone, account.device(), ALICE);

    expect((await phone.books.get(book.id))?.title).toBe('Newer');
  });

  it('a delete on one device removes the book, its notes and its history on the other', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ updatedAt: later() });
    await phone.books.add(book);
    await phone.bookNotes.add(note(book.id, 'A thought'));
    await phone.readingActivity.add({ id: crypto.randomUUID(), bookId: book.id, at: later(), kind: 'progress', unit: 'page', from: 0, to: 10 } as ReadingActivity);
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);
    expect(await laptop.bookNotes.count()).toBe(1);

    await phone.transaction('rw', [phone.books, phone.bookNotes, phone.readingActivity], async () => {
      await phone.bookNotes.where('bookId').equals(book.id).delete();
      await phone.readingActivity.where('bookId').equals(book.id).delete();
      await phone.books.delete(book.id);
    });
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);

    expect(await laptop.books.count()).toBe(0);
    expect(await laptop.bookNotes.count()).toBe(0);
    expect(await laptop.readingActivity.count()).toBe(0);
    expect(account.live('books')).toHaveLength(0);
    // The account keeps only an empty marker.
    expect([...account.records.values()].every((r) => Object.keys(r.data).length === 0)).toBe(true);
  });

  it('an edit made after a delete brings the book back', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ title: 'Keep me', updatedAt: later() });
    await phone.books.add(book);
    await syncOnce(phone, account.device(), ALICE);
    await syncOnce(laptop, account.device(), ALICE);

    await phone.books.delete(book.id);
    await syncOnce(phone, account.device(), ALICE);
    // The laptop edited it later than the delete, before hearing about the delete. The delete is
    // stamped with the real time, so the edit must come after both the test clock and today.
    clock = Math.max(clock, Date.now()) + 24 * 3600_000;
    await laptop.books.update(book.id, { title: 'Edited later', updatedAt: later() });
    await syncOnce(laptop, account.device(), ALICE);
    await syncOnce(phone, account.device(), ALICE);

    expect((await phone.books.get(book.id))?.title).toBe('Edited later');
  });

  it('syncs uploaded cover images', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    const book = makeBook({ cover: { kind: 'upload', coverId: 'cover-1' } });
    await phone.books.add(book);
    await phone.bookCovers.add({ id: 'cover-1', bookId: book.id, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), mimeType: 'image/png', createdAt: later() });
    await syncOnce(phone, account.device(), ALICE);
    expect(account.covers.has('cover-1')).toBe(true);
    // The record holds no image bytes.
    expect(account.live('bookCovers')[0]?.data).not.toHaveProperty('blob');

    await syncOnce(laptop, account.device(), ALICE);
    const cover = await laptop.bookCovers.get('cover-1');
    expect(cover?.blob.size).toBe(3);
  });

  it('when two devices added the same ISBN before syncing, the account copy wins and the local copy loses its ISBN', async () => {
    const account = new FakeAccount();
    const phone = device();
    const laptop = device();
    await phone.books.add(makeBook({ title: 'Phone copy', isbn: '9780306406157' }));
    await syncOnce(phone, account.device(), ALICE);
    await laptop.books.add(makeBook({ title: 'Laptop copy', isbn: '9780306406157' }));

    const result = await syncOnce(laptop, account.device(), ALICE);
    const books = await laptop.books.toArray();
    expect(books).toHaveLength(2);
    expect(books.find((b) => b.title === 'Phone copy')?.isbn).toBe('9780306406157');
    expect(books.find((b) => b.title === 'Laptop copy')?.isbn).toBeUndefined();
    expect(result.problems.join(' ')).toMatch(/Laptop copy/);
    expect(account.live('books')).toHaveLength(2);
  });

  it('a record the account refuses is reported and the rest still go up', async () => {
    const account = new FakeAccount();
    const phone = device();
    // Already in the account from somewhere this device has not pulled from (same ISBN, other id).
    account.records.set('books:other', {
      collection: 'books', id: 'other', data: { isbn: '9780306406157' }, clientUpdatedAt: later(), deleted: false, updatedAt: '2999-01-01T00:00:00.000Z',
    });
    await phone.books.add(makeBook({ title: 'Mine', isbn: '9780306406157' }));
    await phone.books.add(makeBook({ title: 'Fine' }));
    await phone.syncMeta.put({ key: 'state', value: { ownerId: ALICE, cursor: '3000-01-01T00:00:00.000Z' } });

    const result = await syncOnce(phone, account.device(), ALICE);
    expect(result.pushed).toBe(1);
    expect(result.problems[0]).toMatch(/Mine/);
  });

  it('skips records it cannot read instead of storing them', async () => {
    const account = new FakeAccount();
    const laptop = device();
    account.records.set('books:bad', {
      collection: 'books', id: 'bad', data: { id: 'bad', title: '<script>' }, clientUpdatedAt: later(), deleted: false, updatedAt: later(),
    });
    const result = await syncOnce(laptop, account.device(), ALICE);
    expect(await laptop.books.count()).toBe(0);
    expect(result.problems).toHaveLength(1);
  });

  it('keeps changes made offline and sends them once the network is back', async () => {
    const account = new FakeAccount();
    const phone = device();
    await phone.books.add(makeBook({ title: 'Offline book' }));
    account.failNextPush = true;
    await expect(syncOnce(phone, account.device(), ALICE)).rejects.toThrow('network down');
    expect(account.live('books')).toHaveLength(0);
    await syncOnce(phone, account.device(), ALICE);
    expect(account.live('books')).toHaveLength(1);
  });
});

describe('one browser, more than one account', () => {
  it('refuses to mix a library that belongs to another account', async () => {
    const account = new FakeAccount();
    const shared = device();
    await shared.books.add(makeBook());
    await syncOnce(shared, account.device(), ALICE);
    await expect(syncOnce(shared, new FakeAccount().device(), 'user-bob')).rejects.toBeInstanceOf(SyncOwnerError);
  });

  it('removing the library from the browser lets another account start clean, without deleting anything in the first account', async () => {
    const alicesAccount = new FakeAccount();
    const shared = device();
    await shared.books.add(makeBook({ title: 'Alice’s book' }));
    await syncOnce(shared, alicesAccount.device(), ALICE);

    await clearLocalLibrary(shared);
    const bobsAccount = new FakeAccount();
    await syncOnce(shared, bobsAccount.device(), 'user-bob');
    expect(bobsAccount.records.size).toBe(0);
    expect(alicesAccount.live('books')).toHaveLength(1);
    expect((await readSyncState(shared)).ownerId).toBe('user-bob');
  });

  it('forgetting sync keeps the books in the browser and sends no deletes', async () => {
    const account = new FakeAccount();
    const phone = device();
    await phone.books.add(makeBook());
    await syncOnce(phone, account.device(), ALICE);
    await forgetSync(phone);
    expect(await phone.books.count()).toBe(1);
    expect(await phone.syncShadow.count()).toBe(0);
    expect(account.live('books')).toHaveLength(1);
  });
});
