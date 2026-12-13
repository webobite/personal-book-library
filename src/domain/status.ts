import { progressPatch, progressTotal } from './progress';
import type { Book, ReadingStatus } from './types';

/**
 * Side effects of moving a book to a new status. Any status may move to any other.
 *  - to Currently Reading: startedOn becomes today if it was empty.
 *  - to Completed: progress jumps to the total, completedOn becomes today if empty,
 *    and startedOn is filled too if it was empty.
 *  - leaving Completed: completedOn is cleared; progress is kept.
 * Returns only the fields that change (plus `status`).
 */
export function statusChangePatch(book: Book, to: ReadingStatus, today: string): Partial<Book> {
  const patch: Partial<Book> = { status: to };
  if (to === book.status) return patch;

  if (to === 'reading' && !book.startedOn) patch.startedOn = today;

  if (to === 'completed') {
    const total = progressTotal(book);
    if (total > 0) Object.assign(patch, progressPatch(book.format, total));
    if (!book.completedOn) patch.completedOn = today;
    if (!book.startedOn) patch.startedOn = today;
  }

  if (book.status === 'completed' && to !== 'completed') patch.completedOn = undefined;

  return patch;
}

/** True when a progress update has reached the end, so the UI can offer "Mark as completed". */
export function reachedEnd(book: Book): boolean {
  const total = progressTotal(book);
  const current = book.format === 'audiobook' ? book.currentPositionSec : book.currentPage;
  return total > 0 && current >= total && book.status !== 'completed';
}
