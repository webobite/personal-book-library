import { LibraryDatabase } from '@/db/database';
import type { Book } from '@/domain/types';

let counter = 0;

/** A fresh, isolated database for one test. */
export function createTestDb(): LibraryDatabase {
  counter += 1;
  return new LibraryDatabase(`test-db-${counter}-${crypto.randomUUID()}`);
}

export function makeBook(overrides: Partial<Book> = {}): Book {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: 'The Test Book',
    authors: ['A. Author'],
    format: 'physical',
    totalPages: 300,
    currentPage: 0,
    currentPositionSec: 0,
    status: 'want_to_read',
    favourite: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
