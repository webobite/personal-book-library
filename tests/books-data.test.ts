// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import {
  addBook,
  deleteBook,
  getBook,
  getCover,
  listActivity,
  logProgress,
  setFavourite,
  setRating,
  setStatus,
  updateBook,
} from '@/data/books';
import { clock } from '@/data/clock';
import { StorageError } from '@/data/errors';
import { bookInputSchema, type BookInputRaw } from '@/domain/book.schema';

function input(overrides: Partial<BookInputRaw> = {}) {
  return bookInputSchema.parse({
    title: 'Thinking, Fast and Slow',
    authors: ['Daniel Kahneman'],
    format: 'physical',
    totalPages: 500,
    status: 'want_to_read',
    favourite: false,
    ...overrides,
  });
}

let tick = 0;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  tick = 0;
  clock.now = () => new Date(Date.UTC(2026, 11, 13, 12, 0, tick++)).toISOString();
  clock.today = () => '2026-12-13';
});

describe('adding books', () => {
  it('adds a book with generated id and timestamps', async () => {
    const book = await addBook(input());
    expect(book.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(book.createdAt).toBe(book.updatedAt);
    expect(await getBook(book.id)).toEqual(book);
  });

  it('applies status side effects on create', async () => {
    const reading = await addBook(input({ status: 'reading' }));
    expect(reading.startedOn).toBe('2026-12-13');
    const done = await addBook(input({ status: 'completed', completedOn: '2026-11-30' }));
    expect(done.currentPage).toBe(500);
    expect(done.completedOn).toBe('2026-11-30');
  });

  it('blocks a duplicate ISBN and names the existing book', async () => {
    await addBook(input({ isbn: '0-306-40615-2' }));
    const attempt = addBook(input({ title: 'Other', isbn: '9780306406157' }));
    await expect(attempt).rejects.toBeInstanceOf(StorageError);
    await expect(attempt).rejects.toMatchObject({ reason: 'duplicate-isbn', details: { existingTitle: 'Thinking, Fast and Slow' } });
  });

  it('allows many books without an ISBN', async () => {
    await addBook(input());
    await addBook(input());
    expect(await db.books.count()).toBe(2);
  });
});

describe('updating books', () => {
  it('updates fields and bumps updatedAt', async () => {
    const book = await addBook(input());
    const updated = await updateBook(book.id, input({ title: 'New title', genre: 'Psychology' }));
    expect(updated.title).toBe('New title');
    expect(updated.genre).toBe('Psychology');
    expect(updated.updatedAt > book.updatedAt).toBe(true);
    expect(updated.createdAt).toBe(book.createdAt);
  });

  it('lets a book keep its own ISBN but not take another book’s', async () => {
    const a = await addBook(input({ isbn: '9780306406157' }));
    const b = await addBook(input({ title: 'B' }));
    await expect(updateBook(a.id, input({ isbn: '9780306406157' }))).resolves.toBeDefined();
    await expect(updateBook(b.id, input({ title: 'B', isbn: '0306406152' }))).rejects.toMatchObject({ reason: 'duplicate-isbn' });
  });

  it('pulls progress back when the total shrinks', async () => {
    const book = await addBook(input());
    await logProgress(book.id, 450);
    const updated = await updateBook(book.id, input({ totalPages: 300 }));
    expect(updated.currentPage).toBe(300);
  });

  it('logs a status change made in the form', async () => {
    const book = await addBook(input());
    await updateBook(book.id, input({ status: 'reading' }));
    const [entry] = await listActivity(book.id);
    expect(entry).toMatchObject({ kind: 'status', from: 'want_to_read', to: 'reading' });
  });

  it('reports a missing book', async () => {
    await expect(updateBook('missing', input())).rejects.toMatchObject({ reason: 'not-found' });
  });
});

describe('deleting books', () => {
  it('removes the book with its notes, activity and cover', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const book = await addBook(input({ status: 'reading' }), { kind: 'file', blob, mimeType: 'image/jpeg' });
    await logProgress(book.id, 10);
    await db.bookNotes.add({ id: 'n1', bookId: book.id, kind: 'note', text: 'x', createdAt: '', updatedAt: '' });
    await deleteBook(book.id);
    expect(await db.books.count()).toBe(0);
    expect(await db.bookNotes.count()).toBe(0);
    expect(await db.readingActivity.count()).toBe(0);
    expect(await db.bookCovers.count()).toBe(0);
  });
});

describe('status and progress', () => {
  it('records progress and keeps it within the book', async () => {
    const book = await addBook(input({ status: 'reading' }));
    const after = await logProgress(book.id, 120);
    expect(after.currentPage).toBe(120);
    expect(after.lastProgressAt).toBeDefined();
    await expect(logProgress(book.id, 501)).rejects.toMatchObject({ reason: 'invalid' });
    await expect(logProgress(book.id, -1)).rejects.toMatchObject({ reason: 'invalid' });
  });

  it('allows a correction to a lower page and logs it', async () => {
    const book = await addBook(input({ status: 'reading' }));
    await logProgress(book.id, 200);
    await logProgress(book.id, 150);
    const [latest] = await listActivity(book.id);
    expect(latest).toMatchObject({ kind: 'progress', from: 200, to: 150, unit: 'page' });
  });

  it('tracks audiobook position in seconds', async () => {
    const book = await addBook(input({ format: 'audiobook', totalPages: undefined, totalDurationSec: 3600, status: 'reading' }));
    const after = await logProgress(book.id, 1800);
    expect(after.currentPositionSec).toBe(1800);
    expect(after.currentPage).toBe(0);
  });

  it('completing sets progress to 100% and logs both changes', async () => {
    const book = await addBook(input({ status: 'reading' }));
    await logProgress(book.id, 100);
    const done = await setStatus(book.id, 'completed');
    expect(done.currentPage).toBe(500);
    expect(done.completedOn).toBe('2026-12-13');
    const kinds = (await listActivity(book.id)).map((a) => a.kind).sort();
    expect(kinds).toEqual(['progress', 'progress', 'status']);
  });

  it('favourite and rating persist', async () => {
    const book = await addBook(input());
    await setFavourite(book.id, true);
    await setRating(book.id, 4);
    expect(await getBook(book.id)).toMatchObject({ favourite: true, rating: 4 });
    await setRating(book.id, undefined);
    expect((await getBook(book.id))?.rating).toBeUndefined();
  });
});

describe('covers', () => {
  it('stores an uploaded cover separately and replaces it cleanly', async () => {
    const first = new Blob([new Uint8Array([1])], { type: 'image/png' });
    const book = await addBook(input(), { kind: 'file', blob: first, mimeType: 'image/png' });
    expect(book.cover?.kind).toBe('upload');
    const firstId = book.cover?.kind === 'upload' ? book.cover.coverId : '';
    expect((await getCover(firstId))?.blob.size).toBe(1);

    const second = new Blob([new Uint8Array([1, 2])], { type: 'image/webp' });
    const updated = await updateBook(book.id, input(), { action: 'set', cover: { kind: 'file', blob: second, mimeType: 'image/webp' } });
    expect(await getCover(firstId)).toBeUndefined();
    expect(await db.bookCovers.count()).toBe(1);
    expect(updated.cover?.kind).toBe('upload');
  });

  it('switches to a URL cover and removes the old blob', async () => {
    const blob = new Blob([new Uint8Array([1])], { type: 'image/png' });
    const book = await addBook(input(), { kind: 'file', blob, mimeType: 'image/png' });
    const updated = await updateBook(book.id, input(), { action: 'set', cover: { kind: 'url', url: 'https://example.com/c.jpg' } });
    expect(updated.cover).toEqual({ kind: 'url', url: 'https://example.com/c.jpg' });
    expect(await db.bookCovers.count()).toBe(0);
  });

  it('cover survives closing and reopening the database', async () => {
    const blob = new Blob([new Uint8Array([9, 9, 9, 9])], { type: 'image/jpeg' });
    const book = await addBook(input(), { kind: 'file', blob, mimeType: 'image/jpeg' });
    db.close();
    await db.open();
    const reopened = await getBook(book.id);
    const coverId = reopened?.cover?.kind === 'upload' ? reopened.cover.coverId : '';
    expect((await getCover(coverId))?.blob.size).toBe(4);
  });
});
