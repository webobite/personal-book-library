import { db } from '@/db/database';
import { noteInputSchema, type NoteInput } from '@/domain/note.schema';
import { progressTotal } from '@/domain/progress';
import type { Book, BookNote } from '@/domain/types';
import { clock, newId } from './clock';
import { StorageError, withStorageErrors } from './errors';

/** Checks the input and that its page or time fits inside the book. */
function validate(book: Book, input: NoteInput): NoteInput {
  const parsed = noteInputSchema.safeParse(input);
  if (!parsed.success) throw new StorageError('invalid', parsed.error.issues[0]?.message ?? 'That note is not valid.');
  const value = parsed.data;
  const total = progressTotal(book);
  if (book.format === 'audiobook') {
    if (value.page !== undefined) throw new StorageError('invalid', 'Audiobooks use a time, not a page.');
    if (value.positionSec !== undefined && total > 0 && value.positionSec > total) {
      throw new StorageError('invalid', 'That time is past the end of the audiobook.');
    }
  } else {
    if (value.positionSec !== undefined) throw new StorageError('invalid', 'This book uses pages, not a time.');
    if (value.page !== undefined && total > 0 && value.page > total) {
      throw new StorageError('invalid', `This book has ${total} pages.`);
    }
  }
  return value;
}

async function requireBook(id: string): Promise<Book> {
  const book = await db.books.get(id);
  if (!book) throw new StorageError('not-found', 'That book no longer exists.');
  return book;
}

function newest(a: BookNote, b: BookNote): number {
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

export async function addNote(bookId: string, input: NoteInput): Promise<BookNote> {
  return withStorageErrors(() =>
    db.transaction('rw', [db.books, db.bookNotes], async () => {
      const book = await requireBook(bookId);
      const value = validate(book, input);
      const now = clock.now();
      const note: BookNote = { id: newId(), bookId, ...value, createdAt: now, updatedAt: now };
      await db.bookNotes.add(note);
      return note;
    }),
  );
}

export async function updateNote(id: string, input: NoteInput): Promise<BookNote> {
  return withStorageErrors(() =>
    db.transaction('rw', [db.books, db.bookNotes], async () => {
      const existing = await db.bookNotes.get(id);
      if (!existing) throw new StorageError('not-found', 'That note no longer exists.');
      const book = await requireBook(existing.bookId);
      const value = validate(book, input);
      // put() replaces the row, so a cleared page or time is removed rather than kept.
      const next: BookNote = {
        id,
        bookId: existing.bookId,
        ...value,
        createdAt: existing.createdAt,
        updatedAt: clock.now(),
      };
      await db.bookNotes.put(next);
      return next;
    }),
  );
}

export async function deleteNote(id: string): Promise<void> {
  await withStorageErrors(() => db.bookNotes.delete(id));
}

/** One book's notes and quotes, newest first. */
export async function listNotesForBook(bookId: string): Promise<BookNote[]> {
  return withStorageErrors(async () => (await db.bookNotes.where('bookId').equals(bookId).toArray()).sort(newest));
}

/** Every note and quote in the library, newest first. */
export async function listAllNotes(): Promise<BookNote[]> {
  return withStorageErrors(async () => (await db.bookNotes.toArray()).sort(newest));
}
