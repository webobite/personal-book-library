import { BookCheck, BookOpen, Bookmark, Heart, Library, Plus, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookCover } from '@/components/book/book-cover';
import { ProgressBar } from '@/components/book/progress-bar';
import { StatusBadge } from '@/components/book/status';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buildDashboard } from '@/domain/dashboard';
import { todayLocal } from '@/domain/dates';
import { displayPercent, progressLabel } from '@/domain/progress';
import type { Book } from '@/domain/types';
import { useAllBooks } from '@/hooks/use-books';

function Stat({ icon: Icon, label, value, to, hint }: { icon: LucideIcon; label: string; value: number; to: string; hint?: string }) {
  return (
    <Link
      to={to}
      className="rounded-xl border bg-card p-4 shadow-xs transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-sm">{label}</span>
        <Icon className="size-4" aria-hidden />
      </div>
      <p className="mt-2 font-serif text-3xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </Link>
  );
}

function BookLine({ book }: { book: Book }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <BookCover book={book} sizes="thumb" />
      <div className="min-w-0 flex-1">
        <Link to={`/books/${book.id}`} className="block truncate text-sm font-medium hover:underline">
          {book.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">{book.authors.join(', ')}</p>
      </div>
      <StatusBadge status={book.status} className="hidden sm:inline-flex" />
    </li>
  );
}

function ReadingNow({ books }: { books: Book[] }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Currently reading</CardTitle>
        {books.length > 0 && (
          <Link to="/reading" className="text-sm text-muted-foreground hover:underline">
            See all
          </Link>
        )}
      </CardHeader>
      <CardContent>
        {books.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing in progress. Pick something from <Link to="/want-to-read" className="underline">Want to Read</Link>.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {books.map((book) => (
              <li key={book.id} className="flex gap-3">
                <BookCover book={book} className="w-16 shrink-0" />
                <div className="grid min-w-0 flex-1 content-start gap-1.5">
                  <Link to={`/books/${book.id}`} className="line-clamp-2 font-serif font-semibold leading-snug hover:underline">
                    {book.title}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{book.authors.join(', ')}</p>
                  <ProgressBar value={displayPercent(book)} label={`Progress for ${book.title}`} />
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {displayPercent(book)}% · {progressLabel(book)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function BookListCard({ title, books }: { title: string; books: Book[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul aria-label={title} className="-my-2.5 divide-y">
          {books.map((book) => (
            <BookLine key={book.id} book={book} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const books = useAllBooks();
  const data = useMemo(() => (books ? buildDashboard(books, todayLocal()) : undefined), [books]);
  const header = <PageHeader title="Dashboard" description="Your reading at a glance." />;

  if (!data) {
    return (
      <>
        {header}
        <LoadingState rows={4} />
      </>
    );
  }

  if (data.counts.total === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={Library}
          title="Your shelf is empty"
          description="Add the first book you're reading, or bring in a backup you exported earlier."
          action={
            <>
              <Button asChild>
                <Link to="/books/new">
                  <Plus aria-hidden />
                  Add a book
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/settings">
                  <Upload aria-hidden />
                  Import a backup
                </Link>
              </Button>
            </>
          }
        />
      </>
    );
  }

  const { counts } = data;
  return (
    <>
      {header}
      <section aria-label="Library stats" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Library} label="Total books" value={counts.total} to="/books" hint={`${data.favourites} favourite${data.favourites === 1 ? '' : 's'}`} />
        <Stat icon={BookOpen} label="Currently reading" value={counts.reading} to="/reading" hint={counts.on_hold ? `${counts.on_hold} on hold` : undefined} />
        <Stat icon={BookCheck} label="Completed" value={counts.completed} to="/completed" hint={`${data.completedThisYear} this year`} />
        <Stat icon={Bookmark} label="Want to read" value={counts.want_to_read} to="/want-to-read" hint={counts.dropped ? `${counts.dropped} dropped` : undefined} />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <ReadingNow books={data.currentlyReading} />
        <BookListCard title="Recently added" books={data.recentlyAdded} />
        <BookListCard title="Recently updated" books={data.recentlyUpdated} />
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Heart className="size-3" aria-hidden />
        Everything is stored in this browser. Export a backup from Settings now and then.
      </p>
    </>
  );
}
