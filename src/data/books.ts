import { db } from '@/db/database';
import type { BookInput } from '@/domain/book.schema';
import { checkProgressValue, clamp, progressCurrent, progressPatch, progressTotal, progressUnit } from '@/domain/progress';
import { statusChangePatch } from '@/domain/status';
import type { Book, BookCover, CoverMimeType, CoverRef, Rating, ReadingActivity, ReadingStatus } from '@/domain/types';
import { clock, newId } from './clock';
import { StorageError, toStorageError } from './errors';

export type CoverInput =
  | { kind: 'file'; blob: Blob; mimeType: CoverMimeType }
  | { kind: 'url'; url: string };

/** What a cover change asks for: keep as is, replace, or remove. */
export type CoverChange = { action: 'keep' } | { action: 'set'; cover: CoverInput } | { action: 'remove' };

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw toStorageError(error);
  }
}

async function assertIsbnFree(isbn: string | undefined, ownId?: string): Promise<void> {
  if (!isbn) return;
  const existing = await db.books.where('isbn').equals(isbn).first();
  if (existing && existing.id !== ownId) {
    throw new StorageError('duplicate-isbn', `“${existing.title}” already has this ISBN.`, {
      existingId: existing.id,
      existingTitle: existing.title,
    });
  }
}

async function requireBook(id: string): Promise<Book> {
  const book = await db.books.get(id);
  if (!book) throw new StorageError('not-found', 'That book no longer exists.');
  return book;
}

/** Writes a cover blob or returns the URL ref; deletes the old uploaded blob when replaced. */
async function applyCover(bookId: string, current: CoverRef | undefined, change: CoverChange): Promise<CoverRef | undefined> {
  if (change.action === 'keep') return current;
  if (current?.kind === 'upload') await db.bookCovers.delete(current.coverId);
  if (change.action === 'remove') return undefined;
  if (change.cover.kind === 'url') return { kind: 'url', url: change.cover.url };
  const row: BookCover = {
    id: newId(),
    bookId,
    blob: change.cover.blob,
    mimeType: change.cover.mimeType,
    createdAt: clock.now(),
  };
  await db.bookCovers.add(row);
  return { kind: 'upload', coverId: row.id };
}

function statusActivity(bookId: string, from: ReadingStatus, to: ReadingStatus, at: string): ReadingActivity {
  return { id: newId(), bookId, at, kind: 'status', from, to };
}

function progressActivity(book: Book, from: number, to: number, at: string): ReadingActivity {
  return { id: newId(), bookId: book.id, at, kind: 'progress', unit: progressUnit(book.format), from, to };
}

const WRITE_TABLES = () => [db.books, db.bookCovers, db.readingActivity, db.bookNotes] as const;

export async function addBook(input: BookInput, cover?: CoverInput): Promise<Book> {
  return run(() =>
    db.transaction('rw', WRITE_TABLES(), async () => {
      await assertIsbnFree(input.isbn);
      const now = clock.now();
      const id = newId();
      const base: Book = {
        id,
        title: input.title,
        authors: input.authors,
        format: input.format,
        genre: input.genre,
        isbn: input.isbn,
        publisher: input.publisher,
        description: input.description,
        totalPages: input.format === 'audiobook' ? undefined : input.totalPages,
        totalDurationSec: input.format === 'audiobook' ? input.totalDurationSec : undefined,
        currentPage: 0,
        currentPositionSec: 0,
        status: 'want_to_read',
        rating: input.rating,
        favourite: input.favourite,
        personalNote: input.personalNote,
        createdAt: now,
        updatedAt: now,
      };
      // Apply the chosen status's side effects, then let dates the user typed win.
      const book: Book = { ...base, ...statusChangePatch(base, input.status, clock.today()) };
      if (input.startedOn) book.startedOn = input.startedOn;
      if (input.completedOn) book.completedOn = input.completedOn;
      if (input.status === 'completed') book.lastProgressAt = now;
      book.cover = await applyCover(id, undefined, cover ? { action: 'set', cover } : { action: 'keep' });
      await db.books.add(book);
      return book;
    }),
  );
}

export async function updateBook(id: string, input: BookInput, coverChange: CoverChange = { action: 'keep' }): Promise<Book> {
  return run(() =>
    db.transaction('rw', WRITE_TABLES(), async () => {
      const existing = await requireBook(id);
      await assertIsbnFree(input.isbn, id);
      const now = clock.now();
      const activity: ReadingActivity[] = [];

      let next: Book = {
        ...existing,
        title: input.title,
        authors: input.authors,
        format: input.format,
        genre: input.genre,
        isbn: input.isbn,
        publisher: input.publisher,
        description: input.description,
        totalPages: input.format === 'audiobook' ? undefined : input.totalPages,
        totalDurationSec: input.format === 'audiobook' ? input.totalDurationSec : undefined,
        rating: input.rating,
        favourite: input.favourite,
        personalNote: input.personalNote,
        updatedAt: now,
      };

      // A shorter total than the current position pulls progress back to the end.
      const total = progressTotal(next);
      const current = progressCurrent(next);
      if (current > total) {
        Object.assign(next, progressPatch(next.format, clamp(current, 0, total)));
      }

      if (input.status !== existing.status) {
        const before = progressCurrent(next);
        next = { ...next, ...statusChangePatch(next, input.status, clock.today()) };
        activity.push(statusActivity(id, existing.status, input.status, now));
        const after = progressCurrent(next);
        if (after !== before) {
          next.lastProgressAt = now;
          activity.push(progressActivity(next, before, after, now));
        }
      }

      // Dates the user edited in the form win over automatic ones.
      if (input.startedOn !== existing.startedOn) next.startedOn = input.startedOn;
      if (input.completedOn !== existing.completedOn) next.completedOn = input.completedOn;

      next.cover = await applyCover(id, existing.cover, coverChange);
      await db.books.put(next);
      if (activity.length) await db.readingActivity.bulkAdd(activity);
      return next;
    }),
  );
}

/** Deletes a book with its notes, reading activity and uploaded cover. */
export async function deleteBook(id: string): Promise<void> {
  return run(() =>
    db.transaction('rw', WRITE_TABLES(), async () => {
      await db.bookNotes.where('bookId').equals(id).delete();
      await db.readingActivity.where('bookId').equals(id).delete();
      await db.bookCovers.where('bookId').equals(id).delete();
      await db.books.delete(id);
    }),
  );
}

export async function setStatus(id: string, to: ReadingStatus): Promise<Book> {
  return run(() =>
    db.transaction('rw', [db.books, db.readingActivity], async () => {
      const book = await requireBook(id);
      if (book.status === to) return book;
      const now = clock.now();
      const before = progressCurrent(book);
      const next: Book = { ...book, ...statusChangePatch(book, to, clock.today()), updatedAt: now };
      const after = progressCurrent(next);
      const activity: ReadingActivity[] = [statusActivity(id, book.status, to, now)];
      if (after !== before) {
        next.lastProgressAt = now;
        activity.push(progressActivity(next, before, after, now));
      }
      await db.books.put(next);
      await db.readingActivity.bulkAdd(activity);
      return next;
    }),
  );
}

/**
 * Records a new progress value (a page number or a position in seconds).
 * Lower values are allowed so mistakes can be corrected. Values outside 0..total are rejected.
 */
export async function logProgress(id: string, value: number): Promise<Book> {
  return run(() =>
    db.transaction('rw', [db.books, db.readingActivity], async () => {
      const book = await requireBook(id);
      const check = checkProgressValue(book, value);
      if (!check.ok) throw new StorageError('invalid', check.error);
      const before = progressCurrent(book);
      if (check.value === before) return book;
      const now = clock.now();
      const next: Book = { ...book, ...progressPatch(book.format, check.value), lastProgressAt: now, updatedAt: now };
      await db.books.put(next);
      await db.readingActivity.add(progressActivity(next, before, check.value, now));
      return next;
    }),
  );
}

export async function setFavourite(id: string, favourite: boolean): Promise<void> {
  await run(async () => {
    const changed = await db.books.update(id, { favourite, updatedAt: clock.now() });
    if (!changed) throw new StorageError('not-found', 'That book no longer exists.');
  });
}

export async function setRating(id: string, rating: Rating | undefined): Promise<void> {
  await run(async () => {
    const changed = await db.books.update(id, { rating, updatedAt: clock.now() });
    if (!changed) throw new StorageError('not-found', 'That book no longer exists.');
  });
}

export async function getBook(id: string): Promise<Book | undefined> {
  return run(() => db.books.get(id));
}

export async function listBooks(): Promise<Book[]> {
  return run(() => db.books.toArray());
}

export async function getCover(coverId: string): Promise<BookCover | undefined> {
  return run(() => db.bookCovers.get(coverId));
}

export async function listActivity(bookId: string, limit = 10): Promise<ReadingActivity[]> {
  return run(() =>
    db.readingActivity
      .where('[bookId+at]')
      .between([bookId, ''], [bookId, '￿'])
      .reverse()
      .limit(limit)
      .toArray(),
  );
}
