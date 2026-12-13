import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Field, fieldAria } from '@/components/common/field';
import { RatingStars } from '@/components/book/rating-stars';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import type { CoverChange } from '@/data/books';
import { StorageError } from '@/data/errors';
import type { BookInput } from '@/domain/book.schema';
import { FORMAT_LABELS, STATUS_LABELS } from '@/domain/labels';
import { BOOK_FORMATS, READING_STATUSES, type CoverRef, type Rating } from '@/domain/types';
import { CoverPicker } from './cover-picker';
import { bookFormResolver, type BookFormValues } from './form-values';

export interface BookFormProps {
  defaultValues: BookFormValues;
  initialCover?: CoverRef;
  submitLabel: string;
  onSubmit: (input: BookInput, cover: CoverChange) => Promise<void>;
  onCancel: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function BookForm({ defaultValues, initialCover, submitLabel, onSubmit, onCancel }: BookFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BookFormValues, unknown, BookInput>({ defaultValues, resolver: bookFormResolver });
  const authors = useFieldArray({ control, name: 'authors' });
  const [coverChange, setCoverChange] = useState<CoverChange>({ action: 'keep' });
  const [duplicate, setDuplicate] = useState<{ id: string; title: string }>();

  const format = useWatch({ control, name: 'format' });
  const rating = useWatch({ control, name: 'rating' });
  const title = useWatch({ control, name: 'title' });

  const submit = handleSubmit(async (input) => {
    setDuplicate(undefined);
    try {
      await onSubmit(input, coverChange);
    } catch (error) {
      if (error instanceof StorageError && error.reason === 'duplicate-isbn') {
        setError('isbn', { message: 'Another book in your library already has this ISBN.' });
        const id = error.details?.existingId;
        const existingTitle = error.details?.existingTitle;
        if (typeof id === 'string' && typeof existingTitle === 'string') setDuplicate({ id, title: existingTitle });
        return;
      }
      throw error;
    }
  });

  const authorsError = errors.authors?.message ?? errors.authors?.root?.message;

  return (
    <form onSubmit={submit} noValidate className="grid gap-8 md:grid-cols-[11rem_1fr] lg:gap-12">
      <div>
        <CoverPicker initial={initialCover} title={title} onChange={setCoverChange} />
      </div>

      <div className="grid max-w-2xl gap-8">
        <Section title="Essentials">
          <Field id="title" label="Title" required error={errors.title?.message}>
            <Input {...fieldAria('title', errors.title?.message)} autoComplete="off" {...register('title')} />
          </Field>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">
              Authors <span className="text-muted-foreground" aria-hidden>*</span>
            </legend>
            {authors.fields.map((field, index) => (
              <div key={field.id} className="flex gap-2">
                <Input
                  aria-label={`Author ${index + 1}`}
                  aria-invalid={authorsError ? true : undefined}
                  autoComplete="off"
                  {...register(`authors.${index}.name` as const)}
                />
                {authors.fields.length > 1 && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove author ${index + 1}`} onClick={() => authors.remove(index)}>
                    <X />
                  </Button>
                )}
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => authors.append({ name: '' })}>
              <Plus aria-hidden />
              Add another author
            </Button>
            {authorsError && (
              <p role="alert" className="text-xs text-destructive">
                {authorsError}
              </p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="format" label="Format" required>
              <NativeSelect id="format" {...register('format')}>
                {BOOK_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
                  </option>
                ))}
              </NativeSelect>
            </Field>

            {format === 'audiobook' ? (
              <Field id="durationHours" label="Total length" required error={errors.durationHours?.message} hint="Hours and minutes">
                <div className="flex items-center gap-2">
                  <Input
                    {...fieldAria('durationHours', errors.durationHours?.message, true)}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="h"
                    aria-label="Hours"
                    {...register('durationHours')}
                  />
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    placeholder="min"
                    aria-label="Minutes"
                    aria-invalid={errors.durationHours ? true : undefined}
                    {...register('durationMinutes')}
                  />
                </div>
              </Field>
            ) : (
              <Field id="totalPages" label="Total pages" required error={errors.totalPages?.message}>
                <Input
                  {...fieldAria('totalPages', errors.totalPages?.message)}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  {...register('totalPages')}
                />
              </Field>
            )}
          </div>

          <Field id="status" label="Status">
            <NativeSelect id="status" {...register('status')}>
              {READING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </Section>

        <Separator />

        <Section title="Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="genre" label="Genre" error={errors.genre?.message}>
              <Input {...fieldAria('genre', errors.genre?.message)} autoComplete="off" {...register('genre')} />
            </Field>
            <Field
              id="isbn"
              label="ISBN"
              error={errors.isbn?.message}
              hint="Optional. ISBN-10 or ISBN-13, hyphens are fine."
            >
              <Input {...fieldAria('isbn', errors.isbn?.message, true)} inputMode="numeric" autoComplete="off" {...register('isbn')} />
            </Field>
          </div>
          {duplicate && (
            <p className="-mt-2 text-xs">
              It's on{' '}
              <Link to={`/books/${duplicate.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                {duplicate.title}
              </Link>
              .
            </p>
          )}
          <Field id="publisher" label="Publisher" error={errors.publisher?.message}>
            <Input {...fieldAria('publisher', errors.publisher?.message)} autoComplete="off" {...register('publisher')} />
          </Field>
          <Field id="description" label="Description" error={errors.description?.message}>
            <Textarea {...fieldAria('description', errors.description?.message)} rows={4} {...register('description')} />
          </Field>
        </Section>

        <Separator />

        <Section title="Your reading">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="startedOn" label="Started" error={errors.startedOn?.message}>
              <Input {...fieldAria('startedOn', errors.startedOn?.message)} type="date" {...register('startedOn')} />
            </Field>
            <Field id="completedOn" label="Finished" error={errors.completedOn?.message}>
              <Input {...fieldAria('completedOn', errors.completedOn?.message)} type="date" {...register('completedOn')} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Rating</span>
              <RatingStars
                size="md"
                value={rating >= 1 ? (rating as Rating) : undefined}
                onChange={(r) => setValue('rating', r ?? 0, { shouldDirty: true })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="size-4 accent-primary" {...register('favourite')} />
              Favourite
            </label>
          </div>
          <Field
            id="personalNote"
            label="Personal note"
            error={errors.personalNote?.message}
            hint="A short thought about this book. Longer notes and quotes go on the book page."
          >
            <Textarea {...fieldAria('personalNote', errors.personalNote?.message, true)} rows={3} {...register('personalNote')} />
          </Field>
        </Section>

        <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
