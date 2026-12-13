import { ArrowLeft, BookX, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BookCover } from '@/components/book/book-cover';
import { clothFor } from '@/components/book/cloth';
import { FavouriteToggle } from '@/components/book/favourite-toggle';
import { RatingStars } from '@/components/book/rating-stars';
import { StatusSelect } from '@/components/book/status';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, LoadingState } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { deleteBook, setFavourite, setRating, setStatus } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { formatCalendarDate } from '@/domain/dates';
import { FORMAT_LABELS, STATUS_LABELS } from '@/domain/labels';
import type { ReadingStatus } from '@/domain/types';
import { useBook } from '@/hooks/use-books';
import { BookNotesSection } from '@/features/notes/book-notes-section';
import { ActivityList } from './activity-list';
import { ProgressPanel } from './progress-panel';

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="eyebrow">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function BookDetailsPage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const book = useBook(bookId);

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

  const act = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const changeStatus = (status: ReadingStatus) => act(() => setStatus(book.id, status), `Moved to ${STATUS_LABELS[status]}`);

  return (
    <article className="grid gap-8">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/books/${book.id}/edit`}>
              <Pencil aria-hidden />
              Edit
            </Link>
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                <Trash2 aria-hidden />
                Delete
              </Button>
            }
            title={`Delete “${book.title}”?`}
            description="This removes the book with its notes, quotes, reading history and cover. It can't be undone unless you have a backup."
            confirmLabel="Delete book"
            destructive
            onConfirm={() =>
              void act(async () => {
                await deleteBook(book.id);
                navigate('/books', { replace: true });
              }, `Deleted “${book.title}”`)
            }
          />
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-[14rem_1fr] lg:gap-14">
        <div className="relative isolate md:sticky md:top-8 md:self-start">
          {/* A soft wash of the book's own cloth colour sits behind the cover. */}
          <div
            className="pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] opacity-80 blur-2xl"
            style={{ background: `color-mix(in oklch, ${clothFor(book.title).bg} 22%, transparent)` }}
            aria-hidden
          />
          <BookCover book={book} sizes="hero" className="w-40 sm:w-48 md:w-full" />
        </div>

        <div className="grid content-start gap-6">
          <header className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{FORMAT_LABELS[book.format]}</Badge>
              {book.genre && <Badge variant="outline">{book.genre}</Badge>}
            </div>
            <div className="flex items-start justify-between gap-3">
              <h1 className="font-serif text-[2.25rem] leading-[1.05] font-normal tracking-[-0.015em] text-balance sm:text-5xl">{book.title}</h1>
              <FavouriteToggle value={book.favourite} onChange={(v) => void act(() => setFavourite(book.id, v))} />
            </div>
            <p className="text-base text-muted-foreground sm:text-lg">{book.authors.join(', ')}</p>
          </header>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <StatusSelect value={book.status} onChange={(s) => void changeStatus(s)} className="w-52" />
            <RatingStars size="md" value={book.rating} onChange={(r) => void act(() => setRating(book.id, r))} />
          </div>

          <ProgressPanel key={`${book.id}-${book.currentPage}-${book.currentPositionSec}`} book={book} />

          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Meta label="Started">{book.startedOn ? formatCalendarDate(book.startedOn) : '—'}</Meta>
            <Meta label="Finished">{book.completedOn ? formatCalendarDate(book.completedOn) : '—'}</Meta>
            {book.publisher && <Meta label="Publisher">{book.publisher}</Meta>}
            {book.isbn && <Meta label="ISBN">{book.isbn}</Meta>}
          </dl>

          {book.personalNote && (
            <blockquote className="border-l-2 border-brand pl-4 font-serif text-lg leading-relaxed whitespace-pre-wrap italic">
              {book.personalNote}
            </blockquote>
          )}

          {book.description && (
            <section aria-labelledby="about-heading" className="grid gap-2">
              <h2 id="about-heading" className="eyebrow">
                About this book
              </h2>
              <p className="max-w-prose font-serif text-[1.0625rem] leading-[1.65] whitespace-pre-wrap text-foreground/85">{book.description}</p>
            </section>
          )}

          <Separator />
          <BookNotesSection book={book} />

          <Separator />
          <ActivityList bookId={book.id} />
        </div>
      </div>
    </article>
  );
}
