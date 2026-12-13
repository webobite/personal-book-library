import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS,
  countByStatus,
  distinctGenres,
  matchesSearch,
  queryLibrary,
  type LibraryFilters,
} from '@/domain/library-query';
import { makeBook } from './helpers';

const books = [
  makeBook({ id: '1', title: 'Thinking, Fast and Slow', authors: ['Daniel Kahneman'], genre: 'Psychology', status: 'completed', rating: 5, createdAt: '2026-01-01', updatedAt: '2026-06-01', completedOn: '2026-05-01', isbn: '9780374533557', favourite: true }),
  makeBook({ id: '2', title: 'Make It Stick', authors: ['Peter C. Brown', 'Henry Roediger'], genre: 'psychology', status: 'reading', createdAt: '2026-03-01', updatedAt: '2026-12-01' }),
  makeBook({ id: '3', title: 'Sapiens', authors: ['Yuval Noah Harari'], genre: 'History', format: 'audiobook', status: 'want_to_read', rating: 3, createdAt: '2026-02-01', updatedAt: '2026-02-01' }),
  makeBook({ id: '4', title: 'L’Étranger', authors: ['Albert Camus'], status: 'completed', rating: 4, createdAt: '2026-04-01', updatedAt: '2026-04-01', completedOn: '2026-11-20' }),
  makeBook({ id: '5', title: 'a Brief History of Time', authors: ['Stephen Hawking'], genre: 'Physics', status: 'dropped', createdAt: '2026-05-01', updatedAt: '2026-05-01' }),
];

const ids = (list: { id: string }[]) => list.map((b) => b.id);
const f = (overrides: Partial<LibraryFilters>): LibraryFilters => ({ ...EMPTY_FILTERS, ...overrides });

describe('search', () => {
  it('matches title, any author and ISBN, ignoring case and accents', () => {
    expect(ids(queryLibrary(books, f({ search: 'make it' }), 'title'))).toEqual(['2']);
    expect(ids(queryLibrary(books, f({ search: 'roediger' }), 'title'))).toEqual(['2']);
    expect(ids(queryLibrary(books, f({ search: 'etranger' }), 'title'))).toEqual(['4']);
    expect(ids(queryLibrary(books, f({ search: '978-0374' }), 'title'))).toEqual(['1']);
  });

  it('an empty search matches everything', () => {
    expect(matchesSearch(books[0]!, '   ')).toBe(true);
  });
});

describe('filters', () => {
  it('filters by status, format, genre and favourites', () => {
    expect(ids(queryLibrary(books, f({ statuses: ['completed'] }), 'title')).sort()).toEqual(['1', '4']);
    expect(ids(queryLibrary(books, f({ formats: ['audiobook'] }), 'title'))).toEqual(['3']);
    expect(ids(queryLibrary(books, f({ genres: ['Psychology'] }), 'title')).sort()).toEqual(['1', '2']);
    expect(ids(queryLibrary(books, f({ favouritesOnly: true }), 'title'))).toEqual(['1']);
  });

  it('combines search with filters', () => {
    expect(ids(queryLibrary(books, f({ search: 'brown', statuses: ['reading', 'completed'] }), 'title'))).toEqual(['2']);
    expect(queryLibrary(books, f({ search: 'brown', statuses: ['completed'] }), 'title')).toEqual([]);
  });
});

describe('sorting', () => {
  it('sorts by title and author, ignoring case', () => {
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'title'))).toEqual(['5', '4', '2', '3', '1']);
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'author'))).toEqual(['4', '1', '2', '5', '3']);
  });

  it('sorts by recently added and recently updated', () => {
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'recently_added'))).toEqual(['5', '4', '2', '3', '1']);
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'recently_updated'))[0]).toBe('2');
  });

  it('sorts by highest rating with unrated books last', () => {
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'rating'))).toEqual(['1', '4', '3', '5', '2']);
  });

  it('sorts by recently completed with unfinished books last', () => {
    expect(ids(queryLibrary(books, EMPTY_FILTERS, 'recently_completed')).slice(0, 2)).toEqual(['4', '1']);
  });
});

describe('aggregates', () => {
  it('counts by status', () => {
    expect(countByStatus(books)).toEqual({ total: 5, want_to_read: 1, reading: 1, completed: 2, on_hold: 0, dropped: 1 });
  });

  it('lists distinct genres case-insensitively', () => {
    expect(distinctGenres(books)).toEqual(['History', 'Physics', 'Psychology']);
  });
});
