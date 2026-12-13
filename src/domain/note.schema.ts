import { z } from 'zod';

export const NOTE_TEXT_MAX = 5000;

/** What the note form sends. `page` is used for page-based books, `positionSec` for audiobooks. */
export const noteInputSchema = z.object({
  kind: z.enum(['note', 'quote']),
  text: z
    .string()
    .trim()
    .min(1, 'Write something first.')
    .max(NOTE_TEXT_MAX, `Keep it under ${NOTE_TEXT_MAX.toLocaleString()} characters.`),
  page: z.number().int('Use a whole page number.').min(1, 'Pages start at 1.').optional(),
  positionSec: z.number().int().min(0).optional(),
});

export type NoteInput = z.infer<typeof noteInputSchema>;
