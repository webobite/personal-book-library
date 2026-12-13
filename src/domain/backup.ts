import { z } from 'zod';
import { isIsoDate } from './dates';
import { BOOK_FORMATS, READING_STATUSES, type Book, type BookNote, type ReadingActivity } from './types';

export const BACKUP_APP = 'personal-book-library';
export const BACKUP_FORMAT_VERSION = 1;
/** Files larger than this are refused before reading, to keep the tab responsive. */
export const BACKUP_MAX_BYTES = 200 * 1024 * 1024;

const id = z.string().min(1).max(100);
const timestamp = z.string().min(1).max(40).refine((v) => !Number.isNaN(Date.parse(v)), 'Not a valid timestamp.');
const calendarDate = z.string().refine(isIsoDate, 'Not a valid date.');
const count = z.number().int().min(0).max(1_000_000);
const text = (max: number) => z.string().max(max);

const coverRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('upload'), coverId: id }),
  z.object({ kind: z.literal('url'), url: z.string().max(2048).startsWith('https://') }),
]);

export const backupBookSchema = z
  .object({
    id,
    title: z.string().trim().min(1).max(500),
    authors: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
    format: z.enum(BOOK_FORMATS),
    genre: text(80).optional(),
    isbn: z.string().regex(/^97[89]\d{10}$/, 'ISBN must be 13 digits.').optional(),
    publisher: text(200).optional(),
    description: text(5000).optional(),
    totalPages: count.optional(),
    totalDurationSec: count.optional(),
    currentPage: count,
    currentPositionSec: count,
    status: z.enum(READING_STATUSES),
    rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    favourite: z.boolean(),
    personalNote: text(1000).optional(),
    cover: coverRefSchema.optional(),
    startedOn: calendarDate.optional(),
    completedOn: calendarDate.optional(),
    lastProgressAt: timestamp.optional(),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .superRefine((b, ctx) => {
    if (b.totalPages !== undefined && b.currentPage > b.totalPages) {
      ctx.addIssue({ code: 'custom', message: 'current page is past the last page' });
    }
    if (b.totalDurationSec !== undefined && b.currentPositionSec > b.totalDurationSec) {
      ctx.addIssue({ code: 'custom', message: 'listening position is past the end' });
    }
  });

export const backupNoteSchema = z.object({
  id,
  bookId: id,
  kind: z.enum(['note', 'quote']),
  text: z.string().trim().min(1).max(5000),
  page: count.optional(),
  positionSec: count.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const backupActivitySchema = z.discriminatedUnion('kind', [
  z.object({ id, bookId: id, at: timestamp, kind: z.literal('progress'), unit: z.enum(['page', 'second']), from: count, to: count }),
  z.object({ id, bookId: id, at: timestamp, kind: z.literal('status'), from: z.enum(READING_STATUSES), to: z.enum(READING_STATUSES) }),
]);

export const backupCoverSchema = z.object({
  id,
  bookId: id,
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  /** The image bytes, base64-encoded. */
  data: z.string().max(30_000_000).regex(/^[A-Za-z0-9+/]*={0,2}$/, 'Cover data is not base64.'),
  createdAt: timestamp,
});

export const backupFileSchema = z
  .object({
    app: z.literal(BACKUP_APP, { error: 'This is not a Personal Book Library backup.' }),
    formatVersion: z.number().int(),
    exportedAt: timestamp,
    data: z.object({
      books: z.array(backupBookSchema).max(100_000),
      notes: z.array(backupNoteSchema).max(500_000),
      activity: z.array(backupActivitySchema).max(2_000_000),
      covers: z.array(backupCoverSchema).max(100_000),
      settings: z
        .object({ theme: z.enum(['system', 'light', 'dark']).optional(), defaultView: z.enum(['grid', 'list', 'spines']).optional() })
        .optional(),
    }),
  })
  .superRefine((file, ctx) => {
    if (file.formatVersion > BACKUP_FORMAT_VERSION) {
      ctx.addIssue({ code: 'custom', message: 'This backup was made by a newer version of the app. Update the app, then try again.' });
      return;
    }
    if (file.formatVersion < 1) ctx.addIssue({ code: 'custom', message: 'Unknown backup version.' });
    const { books, notes, activity, covers } = file.data;
    const bookIds = new Set<string>();
    const isbns = new Set<string>();
    for (const b of books) {
      if (bookIds.has(b.id)) ctx.addIssue({ code: 'custom', message: `Two books share the id ${b.id}.` });
      bookIds.add(b.id);
      if (b.isbn) {
        if (isbns.has(b.isbn)) ctx.addIssue({ code: 'custom', message: `Two books share the ISBN ${b.isbn}.` });
        isbns.add(b.isbn);
      }
    }
    const coverIds = new Set(covers.map((c) => c.id));
    for (const b of books) {
      if (b.cover?.kind === 'upload' && !coverIds.has(b.cover.coverId)) {
        ctx.addIssue({ code: 'custom', message: `“${b.title}” points to a cover image that is missing from the file.` });
      }
    }
    const orphan = [...notes, ...activity, ...covers].find((row) => !bookIds.has(row.bookId));
    if (orphan) ctx.addIssue({ code: 'custom', message: 'Some notes, history or covers belong to a book that is not in the file.' });
  });

export type BackupFile = z.infer<typeof backupFileSchema>;
export type BackupCover = z.infer<typeof backupCoverSchema>;

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

function describeIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === 'custom') return issue.message;
  const where = issue.path.length ? ` (at ${issue.path.join('.')})` : '';
  return `${issue.message}${where}`;
}

/** Reads a backup file's text. Never throws: every problem becomes a readable message. */
export function parseBackup(json: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'This file is not valid JSON, so it cannot be a backup from this app.' };
  }
  if (!raw || typeof raw !== 'object' || (raw as { app?: unknown }).app !== BACKUP_APP) {
    return { ok: false, error: 'This is not a Personal Book Library backup.' };
  }
  const parsed = backupFileSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `This backup can't be imported: ${first ? describeIssue(first) : 'it is not valid.'}` };
  }
  return { ok: true, backup: parsed.data };
}

export interface BackupSummary {
  exportedAt: string;
  books: number;
  notes: number;
  quotes: number;
  activity: number;
  covers: number;
}

export function summariseBackup(backup: BackupFile): BackupSummary {
  return {
    exportedAt: backup.exportedAt,
    books: backup.data.books.length,
    notes: backup.data.notes.filter((n) => n.kind === 'note').length,
    quotes: backup.data.notes.filter((n) => n.kind === 'quote').length,
    activity: backup.data.activity.length,
    covers: backup.data.covers.length,
  };
}

export type SkipReason = 'same-id' | 'same-isbn';

export interface MergePlan {
  add: Book[];
  skipped: { title: string; reason: SkipReason }[];
  notes: BookNote[];
  activity: ReadingActivity[];
  covers: BackupCover[];
}

/**
 * Works out what a merge would add. A backup book is skipped when the library already
 * has a book with the same id (the same book, exported earlier) or the same ISBN.
 * Its notes, history and cover are skipped with it.
 */
export function planMerge(existing: readonly Pick<Book, 'id' | 'isbn'>[], backup: BackupFile): MergePlan {
  const ids = new Set(existing.map((b) => b.id));
  const isbns = new Set(existing.flatMap((b) => (b.isbn ? [b.isbn] : [])));
  const add: Book[] = [];
  const skipped: MergePlan['skipped'] = [];
  for (const book of backup.data.books) {
    if (ids.has(book.id)) skipped.push({ title: book.title, reason: 'same-id' });
    else if (book.isbn && isbns.has(book.isbn)) skipped.push({ title: book.title, reason: 'same-isbn' });
    else add.push(book as Book);
  }
  const keep = new Set(add.map((b) => b.id));
  return {
    add,
    skipped,
    notes: backup.data.notes.filter((n) => keep.has(n.bookId)) as BookNote[],
    activity: backup.data.activity.filter((a) => keep.has(a.bookId)) as ReadingActivity[],
    covers: backup.data.covers.filter((c) => keep.has(c.bookId)),
  };
}

export function backupFileName(today: string): string {
  return `book-library-backup-${today}.json`;
}
