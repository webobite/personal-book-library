// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { addBook, deleteBook } from '@/data/books';
import { clock } from '@/data/clock';
import { StorageError } from '@/data/errors';
import { addNote, deleteNote, listAllNotes, listNotesForBook, updateNote } from '@/data/notes';
import { bookInputSchema } from '@/domain/book.schema';

let tick = 0;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  tick = 0;
  clock.now = () => new Date(Date.UTC(2026, 11, 13, 12, 0, tick++)).toISOString();
  clock.today = () => '2026-12-13';
});

const physical = () =>
  addBook(bookInputSchema.parse({ title: 'Make It Stick', authors: ['Peter C. Brown'], format: 'physical', totalPages: 336, status: 'reading', favourite: false }));
const audio = () =>
  addBook(bookInputSchema.parse({ title: 'Sapiens', authors: ['Yuval Noah Harari'], format: 'audiobook', totalDurationSec: 3600, status: 'reading', favourite: false }));

async function rejection(promise: Promise<unknown>): Promise<StorageError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof StorageError) return error;
    throw error;
  }
  throw new Error('expected a rejection');
}

describe('notes and quotes', () => {
  it('adds, lists newest first, edits and deletes', async () => {
    const book = await physical();
    const first = await addNote(book.id, { kind: 'note', text: '  Retrieval beats rereading.  ', page: 12 });
    const second = await addNote(book.id, { kind: 'quote', text: 'Learning is deeper when it requires effort.' });
    expect(first.text).toBe('Retrieval beats rereading.');
    expect((await listNotesForBook(book.id)).map((n) => n.id)).toEqual([second.id, first.id]);

    const edited = await updateNote(first.id, { kind: 'note', text: 'Retrieval practice beats rereading.' });
    expect(edited.page).toBeUndefined();
    expect(edited.createdAt).toBe(first.createdAt);
    expect(edited.updatedAt > first.updatedAt).toBe(true);

    await deleteNote(second.id);
    expect((await listAllNotes()).map((n) => n.id)).toEqual([first.id]);
  });

  it('rejects empty text and pages or times outside the book', async () => {
    const book = await physical();
    expect((await rejection(addNote(book.id, { kind: 'note', text: '   ' }))).message).toBe('Write something first.');
    expect((await rejection(addNote(book.id, { kind: 'note', text: 'x', page: 400 }))).message).toBe('This book has 336 pages.');
    expect((await rejection(addNote(book.id, { kind: 'note', text: 'x', positionSec: 10 }))).reason).toBe('invalid');

    const listen = await audio();
    expect((await rejection(addNote(listen.id, { kind: 'quote', text: 'x', positionSec: 4000 }))).reason).toBe('invalid');
    expect((await addNote(listen.id, { kind: 'quote', text: 'x', positionSec: 1800 })).positionSec).toBe(1800);
  });

  it('refuses a note for a missing book and is removed with its book', async () => {
    expect((await rejection(addNote('nope', { kind: 'note', text: 'x' }))).reason).toBe('not-found');
    const book = await physical();
    await addNote(book.id, { kind: 'note', text: 'x' });
    await deleteBook(book.id);
    expect(await listAllNotes()).toEqual([]);
  });
});
