import { BookX } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { addBook, updateBook } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { useBook } from '@/hooks/use-books';
import { BookForm } from './book-form';
import { bookSnapshotSchema } from '@/online/snapshot';
import { bookToFormValues, emptyFormValues, type BookFormValues } from './form-values';
import type { CoverRef } from '@/domain/types';

/** A book suggested from a shared list, a recommendation or a message, passed in router state. */
function usePrefill(): { values: BookFormValues; cover?: CoverRef } | null {
  const location = useLocation();
  const raw = (location.state as { prefill?: unknown } | null)?.prefill;
  const parsed = bookSnapshotSchema.safeParse(raw);
  if (!parsed.success) return null;
  const b = parsed.data;
  return {
    values: {
      ...emptyFormValues(),
      title: b.title,
      authors: b.authors.map((name) => ({ name })),
      isbn: b.isbn ?? '',
    },
    cover: b.coverUrl ? { kind: 'url', url: b.coverUrl } : undefined,
  };
}

export function BookFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const navigate = useNavigate();
  const { bookId } = useParams();
  const book = useBook(mode === 'edit' ? bookId : undefined);
  const prefill = usePrefill();

  if (mode === 'create') {
    return (
      <>
        <PageHeader title="Add book" description={prefill ? 'Check the details and add the page count.' : undefined} />
        <BookForm
          defaultValues={prefill?.values ?? emptyFormValues()}
          initialCover={prefill?.cover}
          submitLabel="Add book"
          onCancel={() => navigate(-1)}
          onSubmit={async (input, cover) => {
            try {
              const chosen =
                cover.action === 'set'
                  ? cover.cover
                  : cover.action === 'keep' && prefill?.cover?.kind === 'url'
                    ? { kind: 'url' as const, url: prefill.cover.url }
                    : undefined;
              const created = await addBook(input, chosen);
              toast.success(`Added “${created.title}”`);
              navigate(`/books/${created.id}`, { replace: true });
            } catch (error) {
              if (error instanceof Error && 'reason' in error && error.reason === 'duplicate-isbn') throw error;
              toast.error(errorMessage(error));
            }
          }}
        />
      </>
    );
  }

  if (book === undefined) return <LoadingState rows={4} />;
  if (book === null) {
    return (
      <EmptyState
        icon={BookX}
        title="Book not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link to="/books">Back to My Books</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PageHeader title="Edit book" description={book.title} />
      <BookForm
        key={book.id}
        defaultValues={bookToFormValues(book)}
        initialCover={book.cover}
        submitLabel="Save changes"
        onCancel={() => navigate(-1)}
        onSubmit={async (input, cover) => {
          try {
            await updateBook(book.id, input, cover);
            toast.success('Changes saved');
            navigate(`/books/${book.id}`, { replace: true });
          } catch (error) {
            if (error instanceof Error && 'reason' in error && error.reason === 'duplicate-isbn') throw error;
            toast.error(errorMessage(error));
          }
        }}
      />
    </>
  );
}
