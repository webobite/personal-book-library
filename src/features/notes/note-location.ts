import { formatDuration } from '@/domain/duration';
import type { BookNote } from '@/domain/types';

/** "p. 42" or "at 1h 05m", or undefined when the note has no location. */
export function noteLocation(note: Pick<BookNote, 'page' | 'positionSec'>): string | undefined {
  if (note.page !== undefined) return `p. ${note.page}`;
  if (note.positionSec !== undefined) return `at ${formatDuration(note.positionSec)}`;
  return undefined;
}
