import type { Book } from '@/domain/types';
import { z } from 'zod';

/**
 * The few fields of a book that go into lists, posts and messages. They never point at the
 * private library: an uploaded cover image stays private, only a cover link is shared.
 */
export interface BookSnapshot {
  title: string;
  authors: string[];
  isbn?: string;
  coverUrl?: string;
}

export const bookSnapshotSchema = z.object({
  title: z.string().trim().min(1).max(500),
  authors: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  isbn: z.string().regex(/^97[89]\d{10}$/).optional(),
  coverUrl: z.string().max(2048).regex(/^https:\/\/\S+$/).optional(),
});

export function snapshotOf(book: Book): BookSnapshot {
  return {
    title: book.title,
    authors: book.authors,
    isbn: book.isbn,
    coverUrl: book.cover?.kind === 'url' ? book.cover.url : undefined,
  };
}

/** Reads a snapshot that came back from the server; anything odd is dropped rather than shown. */
export function readSnapshot(raw: { title?: unknown; authors?: unknown; isbn?: unknown; coverUrl?: unknown }): BookSnapshot | null {
  const parsed = bookSnapshotSchema.safeParse({
    title: raw.title,
    authors: raw.authors,
    isbn: raw.isbn ?? undefined,
    coverUrl: raw.coverUrl ?? undefined,
  });
  return parsed.success ? parsed.data : null;
}
