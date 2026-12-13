import type { Book, BookFormat, ReadingStatus } from './types';
import { READING_STATUSES } from './types';

export const SORT_KEYS = ['recently_added', 'recently_updated', 'title', 'author', 'rating', 'recently_completed'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_LABELS: Record<SortKey, string> = {
  recently_added: 'Recently added',
  recently_updated: 'Recently updated',
  title: 'Title A–Z',
  author: 'Author A–Z',
  rating: 'Highest rated',
  recently_completed: 'Recently completed',
};

export interface LibraryFilters {
  search: string;
  statuses: ReadingStatus[];
  formats: BookFormat[];
  genres: string[];
  favouritesOnly: boolean;
}

export const EMPTY_FILTERS: LibraryFilters = { search: '', statuses: [], formats: [], genres: [], favouritesOnly: false };

/** Lower-case, accent-free text for forgiving comparisons ("Émile" matches "emile"). */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export function matchesSearch(book: Book, search: string): boolean {
  const term = fold(search);
  if (!term) return true;
  if (fold(book.title).includes(term)) return true;
  if (book.authors.some((a) => fold(a).includes(term))) return true;
  const digits = term.replace(/[^0-9x]/g, '');
  if (book.isbn && digits.length >= 3 && book.isbn.includes(digits)) return true;
  return false;
}

export function matchesFilters(book: Book, filters: LibraryFilters): boolean {
  if (filters.statuses.length && !filters.statuses.includes(book.status)) return false;
  if (filters.formats.length && !filters.formats.includes(book.format)) return false;
  if (filters.genres.length) {
    const genre = book.genre ? fold(book.genre) : '';
    if (!filters.genres.some((g) => fold(g) === genre)) return false;
  }
  if (filters.favouritesOnly && !book.favourite) return false;
  return matchesSearch(book, filters.search);
}

function byTitle(a: Book, b: Book): number {
  return collator.compare(a.title, b.title);
}

/** Newest-first comparison for optional ISO strings; missing values go last. */
function newestFirst(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a < b ? 1 : -1;
}

export function compareBooks(sort: SortKey): (a: Book, b: Book) => number {
  switch (sort) {
    case 'recently_added':
      return (a, b) => newestFirst(a.createdAt, b.createdAt) || byTitle(a, b);
    case 'recently_updated':
      return (a, b) => newestFirst(a.updatedAt, b.updatedAt) || byTitle(a, b);
    case 'title':
      return (a, b) => byTitle(a, b) || collator.compare(a.authors[0] ?? '', b.authors[0] ?? '');
    case 'author':
      return (a, b) => collator.compare(a.authors[0] ?? '', b.authors[0] ?? '') || byTitle(a, b);
    case 'rating':
      return (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b);
    case 'recently_completed':
      return (a, b) => newestFirst(a.completedOn, b.completedOn) || newestFirst(a.updatedAt, b.updatedAt);
  }
}

/** Search, filters and sort applied together. Pure, so it is easy to test. */
export function queryLibrary(books: readonly Book[], filters: LibraryFilters, sort: SortKey): Book[] {
  return books.filter((b) => matchesFilters(b, filters)).sort(compareBooks(sort));
}

export function distinctGenres(books: readonly Book[]): string[] {
  const seen = new Map<string, string>();
  for (const b of books) {
    if (b.genre && !seen.has(fold(b.genre))) seen.set(fold(b.genre), b.genre);
  }
  return [...seen.values()].sort(collator.compare);
}

export type StatusCounts = Record<ReadingStatus, number> & { total: number };

export function countByStatus(books: readonly Book[]): StatusCounts {
  const counts = Object.fromEntries(READING_STATUSES.map((s) => [s, 0])) as Record<ReadingStatus, number>;
  for (const b of books) counts[b.status] += 1;
  return { ...counts, total: books.length };
}

export function activeFilterCount(filters: LibraryFilters): number {
  return filters.statuses.length + filters.formats.length + filters.genres.length + (filters.favouritesOnly ? 1 : 0);
}
