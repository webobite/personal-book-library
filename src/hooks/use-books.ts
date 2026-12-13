import { useLiveQuery } from 'dexie-react-hooks';
import { getBook, getCover, listActivity, listBooks } from '@/data/books';
import type { Book, CoverRef, ReadingActivity } from '@/domain/types';
import { useObjectUrl } from './use-object-url';

/** `undefined` while loading, `null` when the book does not exist. */
export function useBook(id: string | undefined): Book | null | undefined {
  return useLiveQuery(async () => (id ? ((await getBook(id)) ?? null) : null), [id]);
}

export function useAllBooks(): Book[] | undefined {
  return useLiveQuery(listBooks, []);
}

export function useActivity(bookId: string, limit = 10): ReadingActivity[] | undefined {
  return useLiveQuery(() => listActivity(bookId, limit), [bookId, limit]);
}

/**
 * Resolves a cover to a displayable URL. Uploaded blobs become object URLs that are
 * revoked when the cover changes or the component unmounts.
 */
export function useCoverUrl(cover: CoverRef | undefined): string | undefined {
  const coverId = cover?.kind === 'upload' ? cover.coverId : undefined;
  const stored = useLiveQuery(async () => (coverId ? ((await getCover(coverId)) ?? null) : null), [coverId]);
  const objectUrl = useObjectUrl(stored?.blob);
  return cover?.kind === 'url' ? cover.url : objectUrl;
}
