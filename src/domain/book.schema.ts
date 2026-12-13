import { z } from 'zod';
import { isIsoDate } from './dates';
import { normaliseIsbn } from './isbn';
import { BOOK_FORMATS, READING_STATUSES } from './types';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === '' ? undefined : v))
    .optional();

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || isIsoDate(v), 'Enter a valid date.');

const optionalPositiveInt = (label: string) =>
  z
    .number({ error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .positive(`${label} must be more than zero.`)
    .max(1_000_000, `${label} is too large.`)
    .optional();

export const coverUrlSchema = z
  .string()
  .trim()
  .max(2048, 'That link is too long.')
  .refine((v) => {
    try {
      const url = new URL(v);
      return url.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Use an https:// image link.');

/**
 * The book form's validated output. The data layer turns this into a stored Book.
 * Shared by the form (via zodResolver) and the data layer, so rules live in one place.
 */
export const bookInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Add a title.').max(500, 'Keep the title under 500 characters.'),
    authors: z
      .array(z.string().trim().max(200, 'Keep each author under 200 characters.'))
      .transform((list) => list.filter((a) => a !== ''))
      .pipe(z.array(z.string()).min(1, 'Add at least one author.').max(20, 'Up to 20 authors.')),
    format: z.enum(BOOK_FORMATS),
    genre: optionalText(80),
    isbn: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const result = normaliseIsbn(v);
        if (!result.ok) {
          ctx.addIssue({ code: 'custom', message: result.error });
          return z.NEVER;
        }
        return result.isbn13;
      }),
    publisher: optionalText(200),
    description: optionalText(5000),
    totalPages: optionalPositiveInt('Total pages'),
    totalDurationSec: optionalPositiveInt('Total duration'),
    status: z.enum(READING_STATUSES),
    rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    favourite: z.boolean(),
    personalNote: optionalText(1000),
    startedOn: optionalDate,
    completedOn: optionalDate,
  })
  .superRefine((book, ctx) => {
    if (book.format === 'audiobook' && !book.totalDurationSec) {
      ctx.addIssue({ code: 'custom', path: ['totalDurationSec'], message: 'Add the audiobook’s total length.' });
    }
    if (book.format !== 'audiobook' && !book.totalPages) {
      ctx.addIssue({ code: 'custom', path: ['totalPages'], message: 'Add the total number of pages.' });
    }
    if (book.startedOn && book.completedOn && book.completedOn < book.startedOn) {
      ctx.addIssue({ code: 'custom', path: ['completedOn'], message: 'Finished date is before the start date.' });
    }
  });

export type BookInputRaw = z.input<typeof bookInputSchema>;
export type BookInput = z.output<typeof bookInputSchema>;
