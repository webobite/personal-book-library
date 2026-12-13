import { describe, expect, it } from 'vitest';
import { queryNotes } from '@/domain/notes-query';
import type { BookNote } from '@/domain/types';
import { makeBook } from './helpers';

const note = (id: string, bookId: string, kind: BookNote['kind'], text: string): BookNote => ({
  id,
  bookId,
  kind,
  text,
  createdAt: '2026-12-01',
  updatedAt: '2026-12-01',
});

describe('notes query', () => {
  const books = [makeBook({ id: 'b1', title: 'Make It Stick', authors: ['Peter C. Brown'] }), makeBook({ id: 'b2', title: 'Sapiens' })];
  const notes = [
    note('n1', 'b1', 'note', 'Retrieval practice beats rereading'),
    note('n2', 'b1', 'quote', 'Learning is deeper when it is effortful'),
    note('n3', 'b2', 'quote', 'Fiction lets us cooperate'),
    note('n4', 'gone', 'note', 'Orphan'),
  ];
  const ids = (r: ReturnType<typeof queryNotes>) => r.map((x) => x.note.id);

  it('drops notes whose book is gone and keeps order', () => {
    expect(ids(queryNotes(notes, books, '', 'all'))).toEqual(['n1', 'n2', 'n3']);
  });

  it('filters by kind', () => {
    expect(ids(queryNotes(notes, books, '', 'quote'))).toEqual(['n2', 'n3']);
  });

  it('searches note text, book title and author', () => {
    expect(ids(queryNotes(notes, books, 'REREADING', 'all'))).toEqual(['n1']);
    expect(ids(queryNotes(notes, books, 'sapiens', 'all'))).toEqual(['n3']);
    expect(ids(queryNotes(notes, books, 'brown', 'quote'))).toEqual(['n2']);
  });
});
