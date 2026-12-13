import { fold } from './library-query';
import type { Book, BookNote, NoteKind } from './types';

export type NoteKindFilter = NoteKind | 'all';

export interface NoteWithBook {
  note: BookNote;
  book: Book;
}

/** Joins notes to their books (dropping orphans) and applies kind and text search. */
export function queryNotes(
  notes: readonly BookNote[],
  books: readonly Book[],
  search: string,
  kind: NoteKindFilter,
): NoteWithBook[] {
  const byId = new Map(books.map((b) => [b.id, b]));
  const term = fold(search);
  const out: NoteWithBook[] = [];
  for (const note of notes) {
    const book = byId.get(note.bookId);
    if (!book) continue;
    if (kind !== 'all' && note.kind !== kind) continue;
    if (term && !fold(note.text).includes(term) && !fold(book.title).includes(term) && !book.authors.some((a) => fold(a).includes(term))) {
      continue;
    }
    out.push({ note, book });
  }
  return out;
}
