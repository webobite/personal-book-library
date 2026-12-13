import { BookX } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { addBook, updateBook } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { useBook } from '@/hooks/use-books';
import { BookForm } from './book-form';
import { bookToFormValues, emptyFormValues } from './form-values';

export function BookFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const navigate = useNavigate();
  const { bookId } = useParams();
  const book = useBook(mode === 'edit' ? bookId : undefined);

  if (mode === 'create') {
    return (
      <>
        <PageHeader title="Add book" />
        <BookForm
          defaultValues={emptyFormValues()}
          submitLabel="Add book"
          onCancel={() => navigate(-1)}
          onSubmit={async (input, cover) => {
            try {
              const created = await addBook(input, cover.action === 'set' ? cover.cover : undefined);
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
