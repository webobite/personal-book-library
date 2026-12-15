import { BACKUP_APP, BACKUP_FORMAT_VERSION, backupFileSchema, type BackupFile } from './backup';
import { csvRecords } from './csv';
import { isIsoDate } from './dates';
import { normaliseIsbn } from './isbn';
import type { Book, BookFormat, Rating, ReadingStatus } from './types';

/** Reading apps whose CSV export this app understands. */
export type ImportSource = 'goodreads' | 'storygraph';

export const IMPORT_SOURCE_LABEL: Record<ImportSource, string> = {
  goodreads: 'Goodreads',
  storygraph: 'The StoryGraph',
};

/** CSV exports bigger than this are refused before reading. */
export const READING_CSV_MAX_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 100_000;

export type ImportSkipReason = 'already-here' | 'duplicate-in-file' | 'missing-title-or-author';

export interface ReadingImportPlan {
  source: ImportSource;
  /** A backup holding only the books to add, ready for `importBackup(backup, 'merge')`. */
  backup: BackupFile;
  skipped: { title: string; reason: ImportSkipReason }[];
}

export type ReadingImportResult = { ok: true; plan: ReadingImportPlan } | { ok: false; error: string };

type Row = Record<string, string>;

interface Mapped {
  title: string;
  authors: string[];
  isbns: string[];
  format: BookFormat;
  status: ReadingStatus;
  rating?: Rating;
  publisher?: string;
  totalPages?: number;
  completedOn?: string;
  addedOn?: string;
}

export function detectSource(headers: readonly string[]): ImportSource | undefined {
  const has = (h: string) => headers.includes(h);
  if (has('Title') && has('Author') && has('Exclusive Shelf')) return 'goodreads';
  if (has('Title') && has('Authors') && has('Read Status')) return 'storygraph';
  return undefined;
}

const clip = (value: string, max: number) => value.slice(0, max).trim();

/** Goodreads wraps ISBNs as ="0439023483" so spreadsheets keep the leading zero. */
function isbnCell(value: string | undefined): string | undefined {
  const cleaned = (value ?? '').replace(/^=?"?/, '').replace(/"$/, '').trim();
  if (!cleaned) return undefined;
  const result = normaliseIsbn(cleaned);
  return result.ok ? result.isbn13 : undefined;
}

function dateCell(value: string | undefined): string | undefined {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec((value ?? '').trim());
  if (!match) return undefined;
  const [, year = '', month = '', day = ''] = match;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : undefined;
}

function ratingCell(value: string | undefined): Rating | undefined {
  const n = Math.round(Number(value));
  return n >= 1 && n <= 5 ? (n as Rating) : undefined;
}

function pagesCell(value: string | undefined): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 1_000_000 ? n : undefined;
}

function authorList(...values: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const authors: string[] = [];
  for (const value of values) {
    for (const part of (value ?? '').split(',')) {
      const name = clip(part, 200);
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        authors.push(name);
      }
    }
  }
  return authors.slice(0, 20);
}

function formatFrom(value: string | undefined): BookFormat {
  const v = (value ?? '').toLowerCase();
  if (/audio/.test(v)) return 'audiobook';
  if (/kindle|ebook|e-book|digital|nook|kobo/.test(v)) return 'ebook';
  return 'physical';
}

function mapGoodreads(row: Row): Mapped {
  const shelf = (row['Exclusive Shelf'] ?? '').toLowerCase();
  const status: ReadingStatus =
    shelf === 'read' ? 'completed' : shelf === 'currently-reading' ? 'reading' : shelf === 'did-not-finish' ? 'dropped' : 'want_to_read';
  return {
    title: clip(row.Title ?? '', 500),
    authors: authorList(row.Author, row['Additional Authors']),
    isbns: [isbnCell(row.ISBN13), isbnCell(row.ISBN)].filter((v): v is string => !!v),
    format: formatFrom(row.Binding),
    status,
    rating: ratingCell(row['My Rating']),
    publisher: clip(row.Publisher ?? '', 200) || undefined,
    totalPages: pagesCell(row['Number of Pages']),
    completedOn: status === 'completed' ? dateCell(row['Date Read']) : undefined,
    addedOn: dateCell(row['Date Added']),
  };
}

function mapStoryGraph(row: Row): Mapped {
  const read = (row['Read Status'] ?? '').toLowerCase();
  const status: ReadingStatus =
    read === 'read'
      ? 'completed'
      : read === 'currently-reading'
        ? 'reading'
        : read === 'did-not-finish'
          ? 'dropped'
          : read === 'paused'
            ? 'on_hold'
            : 'want_to_read';
  return {
    title: clip(row.Title ?? '', 500),
    authors: authorList(row.Authors),
    isbns: [isbnCell(row['ISBN/UID'])].filter((v): v is string => !!v),
    format: formatFrom(row.Format),
    status,
    rating: ratingCell(row['Star Rating']),
    completedOn: status === 'completed' ? dateCell(row['Last Date Read']) : undefined,
    addedOn: dateCell(row['Date Added']),
  };
}

const titleKey = (title: string, firstAuthor: string | undefined) =>
  `${title.toLowerCase().replace(/\s+/g, ' ')}|${(firstAuthor ?? '').toLowerCase().replace(/\s+/g, ' ')}`;

/**
 * Reads a Goodreads or StoryGraph CSV export and works out which books to add.
 * Books already in the library (same ISBN, or same title and first author) and repeats
 * inside the file are skipped. Never throws: every problem becomes a readable message.
 */
export function planReadingImport(
  csvText: string,
  existing: readonly Pick<Book, 'isbn' | 'title' | 'authors'>[],
  now: string,
  newId: () => string,
): ReadingImportResult {
  const { headers, records } = csvRecords(csvText);
  const source = detectSource(headers);
  if (!source) {
    return { ok: false, error: 'This file is not a Goodreads or StoryGraph library export.' };
  }
  if (records.length > MAX_ROWS) {
    return { ok: false, error: `This export has more than ${MAX_ROWS.toLocaleString()} rows, which is more than the app can import at once.` };
  }

  const isbns = new Set(existing.flatMap((b) => (b.isbn ? [b.isbn] : [])));
  const titles = new Set(existing.map((b) => titleKey(b.title, b.authors[0])));
  const fileIsbns = new Set<string>();
  const fileTitles = new Set<string>();
  const skipped: ReadingImportPlan['skipped'] = [];
  const books: BackupFile['data']['books'] = [];

  for (const row of records) {
    const m = source === 'goodreads' ? mapGoodreads(row) : mapStoryGraph(row);
    if (!m.title || m.authors.length === 0) {
      skipped.push({ title: m.title || 'Untitled row', reason: 'missing-title-or-author' });
      continue;
    }
    const isbn = m.isbns[0];
    const key = titleKey(m.title, m.authors[0]);
    if ((isbn && isbns.has(isbn)) || titles.has(key)) {
      skipped.push({ title: m.title, reason: 'already-here' });
      continue;
    }
    if ((isbn && fileIsbns.has(isbn)) || fileTitles.has(key)) {
      skipped.push({ title: m.title, reason: 'duplicate-in-file' });
      continue;
    }
    if (isbn) fileIsbns.add(isbn);
    fileTitles.add(key);

    const createdAt = m.addedOn ? `${m.addedOn}T00:00:00.000Z` : now;
    books.push({
      id: newId(),
      title: m.title,
      authors: m.authors,
      format: m.format,
      isbn,
      publisher: m.publisher,
      totalPages: m.format === 'audiobook' ? undefined : m.totalPages,
      currentPage: m.status === 'completed' && m.format !== 'audiobook' ? (m.totalPages ?? 0) : 0,
      currentPositionSec: 0,
      status: m.status,
      rating: m.rating,
      favourite: false,
      completedOn: m.completedOn,
      createdAt,
      updatedAt: now,
    });
  }

  const parsed = backupFileSchema.safeParse({
    app: BACKUP_APP,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: now,
    data: { books, notes: [], activity: [], covers: [] },
  });
  if (!parsed.success) {
    return { ok: false, error: 'Some rows in this export could not be read. Check that it is the original CSV file.' };
  }
  return { ok: true, plan: { source, backup: parsed.data, skipped } };
}
