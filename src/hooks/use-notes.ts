import { useLiveQuery } from 'dexie-react-hooks';
import { listAllNotes, listNotesForBook } from '@/data/notes';
import type { BookNote } from '@/domain/types';

export function useBookNotes(bookId: string): BookNote[] | undefined {
  return useLiveQuery(() => listNotesForBook(bookId), [bookId]);
}

export function useAllNotes(): BookNote[] | undefined {
  return useLiveQuery(listAllNotes, []);
}
