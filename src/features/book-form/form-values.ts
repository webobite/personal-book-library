import type { FieldErrors, Resolver } from 'react-hook-form';
import { bookInputSchema, type BookInput, type BookInputRaw } from '@/domain/book.schema';
import { joinDuration, splitDuration } from '@/domain/duration';
import type { Book, BookFormat, Rating, ReadingStatus } from '@/domain/types';

/** What the form inputs hold: strings as typed, converted only on submit. */
export interface BookFormValues {
  title: string;
  authors: { name: string }[];
  format: BookFormat;
  genre: string;
  isbn: string;
  publisher: string;
  description: string;
  totalPages: string;
  durationHours: string;
  durationMinutes: string;
  status: ReadingStatus;
  rating: number;
  favourite: boolean;
  personalNote: string;
  startedOn: string;
  completedOn: string;
}

export function emptyFormValues(): BookFormValues {
  return {
    title: '',
    authors: [{ name: '' }],
    format: 'physical',
    genre: '',
    isbn: '',
    publisher: '',
    description: '',
    totalPages: '',
    durationHours: '',
    durationMinutes: '',
    status: 'want_to_read',
    rating: 0,
    favourite: false,
    personalNote: '',
    startedOn: '',
    completedOn: '',
  };
}

export function bookToFormValues(book: Book): BookFormValues {
  const duration = book.totalDurationSec ? splitDuration(book.totalDurationSec) : undefined;
  return {
    title: book.title,
    authors: book.authors.map((name) => ({ name })),
    format: book.format,
    genre: book.genre ?? '',
    isbn: book.isbn ?? '',
    publisher: book.publisher ?? '',
    description: book.description ?? '',
    totalPages: book.totalPages ? String(book.totalPages) : '',
    durationHours: duration ? String(duration.h) : '',
    durationMinutes: duration ? String(duration.m) : '',
    status: book.status,
    rating: book.rating ?? 0,
    favourite: book.favourite,
    personalNote: book.personalNote ?? '',
    startedOn: book.startedOn ?? '',
    completedOn: book.completedOn ?? '',
  };
}

function toNumber(text: string): number | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : Number(trimmed);
}

export function formValuesToRaw(values: BookFormValues): BookInputRaw {
  const hours = toNumber(values.durationHours);
  const minutes = toNumber(values.durationMinutes);
  const hasDuration = hours !== undefined || minutes !== undefined;
  return {
    title: values.title,
    authors: values.authors.map((a) => a.name),
    format: values.format,
    genre: values.genre,
    isbn: values.isbn,
    publisher: values.publisher,
    description: values.description,
    totalPages: values.format === 'audiobook' ? undefined : toNumber(values.totalPages),
    totalDurationSec:
      values.format === 'audiobook' && hasDuration
        ? Number.isFinite(hours ?? 0) && Number.isFinite(minutes ?? 0)
          ? joinDuration(hours ?? 0, minutes ?? 0, 0)
          : Number.NaN
        : undefined,
    status: values.status,
    rating: values.rating >= 1 && values.rating <= 5 ? (values.rating as Rating) : undefined,
    favourite: values.favourite,
    personalNote: values.personalNote,
    startedOn: values.startedOn,
    completedOn: values.completedOn,
  };
}

const FIELD_FOR_PATH: Record<string, keyof BookFormValues> = {
  totalDurationSec: 'durationHours',
};

/** React Hook Form resolver backed by the shared Zod schema. */
export const bookFormResolver: Resolver<BookFormValues, unknown, BookInput> = async (values) => {
  const result = bookInputSchema.safeParse(formValuesToRaw(values));
  if (result.success) return { values: result.data, errors: {} };
  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of result.error.issues) {
    const head = String(issue.path[0] ?? 'root');
    const field = FIELD_FOR_PATH[head] ?? head;
    if (!errors[field]) errors[field] = { type: issue.code, message: issue.message };
  }
  return { values: {}, errors: errors as FieldErrors<BookFormValues> };
};
