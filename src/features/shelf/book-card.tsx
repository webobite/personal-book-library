import { Link } from 'react-router-dom';
import { BookCover } from '@/components/book/book-cover';
import { FavouriteToggle } from '@/components/book/favourite-toggle';
import { ProgressBar } from '@/components/book/progress-bar';
import { RatingStars } from '@/components/book/rating-stars';
import { StatusSelect } from '@/components/book/status';
import { FORMAT_LABELS } from '@/domain/labels';
import { displayPercent, progressLabel } from '@/domain/progress';
import type { Book } from '@/domain/types';
import { useBookActions } from '@/hooks/use-book-actions';

function Progress({ book }: { book: Book }) {
  if (book.status !== 'reading' && book.status !== 'on_hold') return null;
  const pct = displayPercent(book);
  return (
    <div className="grid gap-1">
      <ProgressBar value={pct} label={`Progress for ${book.title}`} />
      <span className="text-xs text-muted-foreground tabular-nums">
        {pct}% · {progressLabel(book)}
      </span>
    </div>
  );
}

/** A grid card. The title is the link; status and favourite change in place. */
export function BookCard({ book }: { book: Book }) {
  const { changeStatus, toggleFavourite } = useBookActions();
  return (
    <article aria-label={book.title} className="group flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs">
      <Link to={`/books/${book.id}`} tabIndex={-1} aria-hidden className="block">
        <BookCover book={book} className="w-full transition-transform group-hover:-translate-y-0.5" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-1">
          <div className="min-w-0">
            <h2 className="line-clamp-2 font-serif text-base leading-snug font-semibold">
              <Link to={`/books/${book.id}`} className="outline-none hover:underline focus-visible:underline">
                {book.title}
              </Link>
            </h2>
            <p className="line-clamp-1 text-sm text-muted-foreground">{book.authors.join(', ')}</p>
          </div>
          <div className="-mt-1 -mr-1 shrink-0">
            <FavouriteToggle value={book.favourite} onChange={(v) => void toggleFavourite(book, v)} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {FORMAT_LABELS[book.format]}
          {book.genre ? ` · ${book.genre}` : ''}
        </p>
        {book.rating ? <RatingStars value={book.rating} /> : null}
        <Progress book={book} />
        <StatusSelect
          className="mt-auto h-8 text-xs"
          label={`Status of ${book.title}`}
          value={book.status}
          onChange={(to) => void changeStatus(book, to)}
        />
      </div>
    </article>
  );
}

/** A compact row for the list view. */
export function BookRow({ book }: { book: Book }) {
  const { changeStatus, toggleFavourite } = useBookActions();
  const showProgress = book.status === 'reading' || book.status === 'on_hold';
  return (
    <li aria-label={book.title} className="flex items-center gap-3 px-3 py-3 sm:gap-4">
      <Link to={`/books/${book.id}`} tabIndex={-1} aria-hidden className="shrink-0">
        <BookCover book={book} sizes="thumb" />
      </Link>
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-medium">
          <Link to={`/books/${book.id}`} className="outline-none hover:underline focus-visible:underline">
            {book.title}
          </Link>
        </h2>
        <p className="truncate text-sm text-muted-foreground">
          {book.authors.join(', ')} · {FORMAT_LABELS[book.format]}
        </p>
        {showProgress && (
          <div className="mt-1.5 flex max-w-xs items-center gap-2">
            <ProgressBar value={displayPercent(book)} label={`Progress for ${book.title}`} />
            <span className="text-xs text-muted-foreground tabular-nums">{displayPercent(book)}%</span>
          </div>
        )}
      </div>
      {book.rating ? (
        <div className="hidden lg:block">
          <RatingStars value={book.rating} />
        </div>
      ) : null}
      <FavouriteToggle value={book.favourite} onChange={(v) => void toggleFavourite(book, v)} />
      <StatusSelect
        className="h-8 w-36 shrink-0 text-xs sm:w-40"
        label={`Status of ${book.title}`}
        value={book.status}
        onChange={(to) => void changeStatus(book, to)}
      />
    </li>
  );
}
