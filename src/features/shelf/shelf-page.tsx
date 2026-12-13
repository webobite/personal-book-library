import { Library, Plus, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { STATUS_LABELS } from '@/domain/labels';
import { distinctGenres, queryLibrary } from '@/domain/library-query';
import type { ReadingStatus } from '@/domain/types';
import { useAllBooks } from '@/hooks/use-books';
import { useUiStore } from '@/stores/ui-store';
import { BookCard, BookRow } from './book-card';
import { ShelfToolbar } from './shelf-toolbar';
import { SpineShelf } from './spine-shelf';

const EMPTY_COPY: Record<ReadingStatus | 'all', { title: string; description: string }> = {
  all: { title: 'Your shelf is empty', description: 'Add the first book you are reading or want to read.' },
  reading: { title: 'Nothing in progress', description: 'Books you mark as Currently Reading show up here.' },
  want_to_read: { title: 'No books saved for later', description: 'Books you mark as Want to Read show up here.' },
  completed: { title: 'No finished books yet', description: 'Books you mark as Completed show up here.' },
  on_hold: { title: 'Nothing on hold', description: 'Books you pause show up here.' },
  dropped: { title: 'Nothing dropped', description: 'Books you stop reading show up here.' },
};

export function ShelfPage({ status }: { status?: ReadingStatus }) {
  const books = useAllBooks();
  const filters = useUiStore((s) => s.filters);
  const sort = useUiStore((s) => s.sort);
  const view = useUiStore((s) => s.shelfView);
  const clearFilters = useUiStore((s) => s.clearFilters);
  const setSearch = useUiStore((s) => s.setSearch);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const onShelf = useMemo(() => (books ?? []).filter((b) => !status || b.status === status), [books, status]);
  const genres = useMemo(() => distinctGenres(onShelf), [onShelf]);
  const visible = useMemo(
    () => queryLibrary(onShelf, status ? { ...filters, statuses: [] } : filters, sort),
    [onShelf, filters, sort, status],
  );

  const title = status ? STATUS_LABELS[status] : 'My Books';
  const header = (
    <PageHeader
      title={title}
      description={books && onShelf.length > 0 ? `${onShelf.length} book${onShelf.length === 1 ? '' : 's'}` : undefined}
    />
  );

  if (books === undefined) {
    return (
      <>
        {header}
        <LoadingState rows={5} variant="shelf" />
      </>
    );
  }

  if (onShelf.length === 0) {
    const copy = EMPTY_COPY[status ?? 'all'];
    return (
      <>
        {header}
        <EmptyState
          icon={Library}
          title={copy.title}
          description={copy.description}
          action={
            <Button asChild variant="brand">
              <Link to="/books/new">
                <Plus aria-hidden />
                Add a book
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      {header}
      <ShelfToolbar
        genres={genres}
        showStatusFilter={!status}
        filtersOpen={filtersOpen}
        onFiltersOpenChange={setFiltersOpen}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {visible.length} of {onShelf.length} books shown
      </p>
      {visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No books match"
          description="Try a different search or loosen the filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                clearFilters();
                setSearch('');
              }}
            >
              Clear search and filters
            </Button>
          }
        />
      ) : view === 'spines' ? (
        <SpineShelf books={visible} label={`${title} shelf`} />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      ) : (
        <ul aria-label={`${title} list`} className="divide-y overflow-hidden rounded-lg border bg-card shadow-[var(--shadow-paper)]">
          {visible.map((book) => (
            <BookRow key={book.id} book={book} />
          ))}
        </ul>
      )}
    </>
  );
}
