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
import { cn } from '@/lib/utils';

function Progress({ book }: { book: Book }) {
  if (book.status !== 'reading' && book.status !== 'on_hold') return null;
  const pct = displayPercent(book);
  return (
    <div className="grid gap-1">
      <ProgressBar value={pct} label={`Progress for ${book.title}`} className="h-1" />
      <span className="text-[0.6875rem] text-muted-foreground tabular-nums">
        {pct}% · {progressLabel(book)}
      </span>
    </div>
  );
}

/**
 * A book standing on the shelf: the cover carries the card, with no box around
 * it. The title is the link; favourite and status change in place.
 */
export function BookCard({ book }: { book: Book }) {
  const { changeStatus, toggleFavourite } = useBookActions();
  return (
    <article aria-label={book.title} className="group flex flex-col gap-3">
      <div className="relative">
        <Link to={`/books/${book.id}`} tabIndex={-1} aria-hidden className="block">
          <BookCover book={book} className="w-full" lift />
        </Link>
        <div
          className={cn(
            'absolute top-1.5 right-1.5 rounded-full bg-card/90 shadow-[var(--shadow-paper)] backdrop-blur transition-opacity duration-200',
            !book.favourite && '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
          )}
        >
          <FavouriteToggle value={book.favourite} onChange={(v) => void toggleFavourite(book, v)} />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="line-clamp-2 font-serif text-[1.0625rem] leading-snug font-normal">
          <Link to={`/books/${book.id}`} className="transition-colors hover:text-brand focus-visible:text-brand">
            {book.title}
          </Link>
        </h2>
        <p className="line-clamp-1 text-[0.8125rem] text-muted-foreground">{book.authors.join(', ')}</p>
        <p className="text-[0.6875rem] tracking-wide text-muted-foreground uppercase">
          {FORMAT_LABELS[book.format]}
          {book.genre ? ` · ${book.genre}` : ''}
        </p>
        {book.rating ? <RatingStars value={book.rating} /> : null}
        <Progress book={book} />
        <StatusSelect
          className="mt-auto pt-1 [&_select]:h-8 [&_select]:text-xs"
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
    <li aria-label={book.title} className="group flex items-center gap-3 px-3 py-3 transition-colors hover:bg-accent/40 sm:gap-4 sm:px-4">
      <Link to={`/books/${book.id}`} tabIndex={-1} aria-hidden className="shrink-0">
        <BookCover book={book} sizes="thumb" lift />
      </Link>
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-serif text-base">
          <Link to={`/books/${book.id}`} className="transition-colors hover:text-brand focus-visible:text-brand">
            {book.title}
          </Link>
        </h2>
        <p className="truncate text-sm text-muted-foreground">
          {book.authors.join(', ')} · {FORMAT_LABELS[book.format]}
        </p>
        {showProgress && (
          <div className="mt-1.5 flex max-w-xs items-center gap-2">
            <ProgressBar value={displayPercent(book)} label={`Progress for ${book.title}`} className="h-1" />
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
        className="w-32 shrink-0 sm:w-40 [&_select]:h-8 [&_select]:text-xs"
        label={`Status of ${book.title}`}
        value={book.status}
        onChange={(to) => void changeStatus(book, to)}
      />
    </li>
  );
}
