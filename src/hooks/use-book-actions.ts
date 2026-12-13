import { useCallback } from 'react';
import { toast } from 'sonner';
import { setFavourite, setStatus } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { STATUS_LABELS } from '@/domain/labels';
import type { Book, ReadingStatus } from '@/domain/types';

/** Quick actions used on shelf cards and the dashboard, with toasts for the result. */
export function useBookActions() {
  const changeStatus = useCallback(async (book: Book, to: ReadingStatus) => {
    try {
      await setStatus(book.id, to);
      toast.success(`“${book.title}” moved to ${STATUS_LABELS[to]}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }, []);

  const toggleFavourite = useCallback(async (book: Book, value: boolean) => {
    try {
      await setFavourite(book.id, value);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }, []);

  return { changeStatus, toggleFavourite };
}
