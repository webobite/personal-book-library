/**
 * Core entity types. These are the shapes stored in IndexedDB.
 * The portable backup format lives in `domain/backup` and is mapped explicitly,
 * so internal storage can change without breaking old backups.
 */

export const BOOK_FORMATS = ['physical', 'ebook', 'audiobook'] as const;
export type BookFormat = (typeof BOOK_FORMATS)[number];

export const READING_STATUSES = ['want_to_read', 'reading', 'completed', 'on_hold', 'dropped'] as const;
export type ReadingStatus = (typeof READING_STATUSES)[number];

export type Rating = 1 | 2 | 3 | 4 | 5;

/** A cover is either an uploaded image (stored in `bookCovers`) or an external https URL. */
export type CoverRef = { kind: 'upload'; coverId: string } | { kind: 'url'; url: string };

export interface Book {
  id: string;
  title: string;
  /** At least one author, in display order. */
  authors: string[];
  format: BookFormat;
  genre?: string;
  /** Normalised ISBN-13 (digits only). Undefined when the book has no ISBN. */
  isbn?: string;
  publisher?: string;
  description?: string;
  /** Required for physical books and eBooks. */
  totalPages?: number;
  /** Required for audiobooks, in seconds. */
  totalDurationSec?: number;
  currentPage: number;
  currentPositionSec: number;
  status: ReadingStatus;
  rating?: Rating;
  favourite: boolean;
  /** The single short personal observation shown on the book. Longer notes live in `bookNotes`. */
  personalNote?: string;
  cover?: CoverRef;
  /** Calendar dates, YYYY-MM-DD. */
  startedOn?: string;
  completedOn?: string;
  /** ISO timestamps. */
  lastProgressAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type NoteKind = 'note' | 'quote';

export interface BookNote {
  id: string;
  bookId: string;
  kind: NoteKind;
  /** Plain text. Always rendered as text, never as HTML. */
  text: string;
  page?: number;
  positionSec?: number;
  createdAt: string;
  updatedAt: string;
}

export type ReadingActivity =
  | {
      id: string;
      bookId: string;
      at: string;
      kind: 'progress';
      unit: 'page' | 'second';
      from: number;
      to: number;
    }
  | {
      id: string;
      bookId: string;
      at: string;
      kind: 'status';
      from: ReadingStatus;
      to: ReadingStatus;
    };

export type CoverMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface BookCover {
  id: string;
  bookId: string;
  blob: Blob;
  mimeType: CoverMimeType;
  createdAt: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';
export type ShelfView = 'grid' | 'list' | 'spines';

export interface SettingsMap {
  theme: ThemePreference;
  defaultView: ShelfView;
  /** ISO timestamp of the last successful export, or empty. */
  lastBackupAt: string;
  /** How many books to finish this calendar year. 0 means no goal. */
  readingGoal: number;
}

export type SettingKey = keyof SettingsMap;

export interface SettingRow<K extends SettingKey = SettingKey> {
  key: K;
  value: SettingsMap[K];
}

export const DEFAULT_SETTINGS: SettingsMap = {
  theme: 'system',
  defaultView: 'grid',
  lastBackupAt: '',
  readingGoal: 0,
};

/** The library tables that online mode keeps in step with the account. */
export const SYNC_COLLECTIONS = ['books', 'bookCovers', 'bookNotes', 'readingActivity'] as const;
export type SyncCollection = (typeof SYNC_COLLECTIONS)[number];

export interface SyncShadowRow {
  /** `${collection}:${id}` */
  key: string;
  collection: SyncCollection;
  id: string;
  /** The row's version (its last-changed time) when it last matched the account. */
  version: string;
}

export interface SyncState {
  /** The account this browser's library belongs to. Unset until someone signs in and agrees. */
  ownerId?: string;
  /** Server time of the newest change this browser has fetched. */
  cursor?: string;
  lastSyncedAt?: string;
}

export interface SyncMetaRow {
  key: 'state';
  value: SyncState;
}
