import type { BookFormat, ReadingStatus } from './types';

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  want_to_read: 'Want to Read',
  reading: 'Currently Reading',
  completed: 'Completed',
  on_hold: 'On Hold',
  dropped: 'Dropped',
};

export const FORMAT_LABELS: Record<BookFormat, string> = {
  physical: 'Physical',
  ebook: 'eBook',
  audiobook: 'Audiobook',
};
