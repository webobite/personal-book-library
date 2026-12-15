import { ArrowRight, BookOpenText, Plus, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BookCover } from '@/components/book/book-cover';
import { ProgressBar } from '@/components/book/progress-bar';
import { StatusBadge } from '@/components/book/status';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { logProgress, setStatus } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { buildDashboard, readingGoalProgress, type GoalProgress } from '@/domain/dashboard';
import { todayLocal } from '@/domain/dates';
import { displayPercent, progressCurrent, progressLabel, progressTotal, progressUnit } from '@/domain/progress';
import { reachedEnd } from '@/domain/status';
import type { Book } from '@/domain/types';
import { useAllBooks } from '@/hooks/use-books';
import { useSettings } from '@/hooks/use-settings';

function todayHeading(now = new Date()): string {
  return now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

function Stat({ label, value, to, hint }: { label: string; value: number; to: string; hint?: string }) {
  return (
    <Link
      to={to}
      className="group grid content-start gap-1 border-input px-1 py-4 transition-colors sm:px-5 [&:not(:first-child)]:border-l max-sm:[&:nth-child(3)]:border-l-0 max-sm:[&:nth-child(n+3)]:border-t"
    >
      <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">{label}</span>
      <span className="font-serif text-[2.75rem] leading-none font-light tabular-nums tracking-tight transition-colors group-hover:text-brand">
        {value}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Link>
  );
}

/** Update your page right from the dashboard: the one thing you do most often. */
function QuickLog({ book }: { book: Book }) {
  const [value, setValue] = useState(String(progressCurrent(book)));
  const [saving, setSaving] = useState(false);
  const total = progressTotal(book);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await logProgress(book.id, Number(value));
      if (reachedEnd(updated)) {
        toast('You reached the end.', {
          action: { label: 'Mark as completed', onClick: () => void setStatus(book.id, 'completed') },
        });
      } else {
        toast.success(`Page ${updated.currentPage ?? value} saved`);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-x-2 gap-y-2" noValidate>
      <label className="text-sm text-muted-foreground" htmlFor={`quick-${book.id}`}>
        On page
      </label>
      <Input
        id={`quick-${book.id}`}
        type="number"
        inputMode="numeric"
        min={0}
        max={total || undefined}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-9 w-20 tabular-nums"
      />
      {total > 0 && <span className="text-sm text-muted-foreground tabular-nums">of {total}</span>}
      <Button type="submit" size="sm" variant="outline" disabled={saving} className="ml-1">
        Save
      </Button>
    </form>
  );
}

function NowReading({ books }: { books: Book[] }) {
  const [lead, ...rest] = books;
  if (!lead) {
    return (
      <section aria-labelledby="now-heading" className="rounded-lg border border-dashed border-input p-6">
        <h2 id="now-heading" className="eyebrow mb-2">
          Currently reading
        </h2>
        <p className="font-serif text-xl">Nothing open right now.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Pick something from{' '}
          <Link to="/want-to-read" className="underline decoration-brand/50 underline-offset-4 hover:decoration-brand">
            Want to Read
          </Link>
          .
        </p>
      </section>
    );
  }
  const pct = displayPercent(lead);
  return (
    <section aria-labelledby="now-heading" className="grid gap-6">
      <div className="flex items-baseline justify-between">
        <h2 id="now-heading" className="eyebrow">
          Currently reading
        </h2>
        <Link to="/reading" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          See all <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <article className="grid grid-cols-[6.5rem_1fr] items-start gap-5 sm:grid-cols-[9rem_1fr] sm:gap-8">
        <Link to={`/books/${lead.id}`} tabIndex={-1} aria-hidden className="group">
          <BookCover book={lead} sizes="hero" lift />
        </Link>
        <div className="grid min-w-0 content-start gap-3 pt-1">
          <div>
            <Link to={`/books/${lead.id}`} className="font-serif text-2xl leading-tight font-normal text-balance hover:text-brand sm:text-[2rem]">
              {lead.title}
            </Link>
            <p className="mt-1 text-sm text-muted-foreground">{lead.authors.join(', ')}</p>
          </div>
          <div className="grid max-w-md gap-1.5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground tabular-nums">{progressLabel(lead)}</span>
              <span className="font-serif text-xl tabular-nums">{pct}%</span>
            </div>
            <ProgressBar value={pct} label={`Progress for ${lead.title}`} className="h-1" />
          </div>
          {progressUnit(lead.format) === 'page' ? (
            <QuickLog key={`${lead.id}-${progressCurrent(lead)}`} book={lead} />
          ) : (
            <Link to={`/books/${lead.id}`} className="text-sm underline decoration-brand/50 underline-offset-4 hover:decoration-brand">
              Log listening time
            </Link>
          )}
        </div>
      </article>

      {rest.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-3">
          {rest.map((book) => (
            <li key={book.id} className="group flex gap-3">
              <Link to={`/books/${book.id}`} tabIndex={-1} aria-hidden className="shrink-0">
                <BookCover book={book} className="w-12" lift />
              </Link>
              <div className="grid min-w-0 flex-1 content-start gap-1.5">
                <Link to={`/books/${book.id}`} className="line-clamp-2 font-serif text-base leading-snug hover:text-brand">
                  {book.title}
                </Link>
                <ProgressBar value={displayPercent(book)} label={`Progress for ${book.title}`} className="h-1" />
                <span className="text-xs text-muted-foreground tabular-nums">{displayPercent(book)}%</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Recent additions as a real shelf: covers standing on a plank, swipeable on phones. */
function RecentShelf({ books }: { books: Book[] }) {
  return (
    <section aria-labelledby="recent-heading" className="grid gap-4">
      <div className="flex items-baseline justify-between">
        <h2 id="recent-heading" className="eyebrow">
          Recently added
        </h2>
        <Link to="/books" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          Whole library <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <div className="relative">
        <ul aria-label="Recently added" className="scroll-shelf -mx-4 flex gap-4 overflow-x-auto px-4 pt-2 pb-3 sm:mx-0 sm:gap-6 sm:px-1">
          {books.map((book) => (
            <li key={book.id} className="group w-[6.5rem] shrink-0 sm:w-28">
              <Link to={`/books/${book.id}`} className="grid gap-2">
                <BookCover book={book} lift />
                <span className="line-clamp-2 text-xs leading-snug font-medium">{book.title}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="pointer-events-none absolute inset-x-0 top-[calc(0.5rem+(6.5rem*1.5))] h-1.5 rounded-full bg-shelf sm:top-[calc(0.5rem+(7rem*1.5))]" aria-hidden />
      </div>
    </section>
  );
}

function RecentlyUpdated({ books }: { books: Book[] }) {
  return (
    <section aria-labelledby="updated-heading" className="grid content-start gap-3">
      <h2 id="updated-heading" className="eyebrow">
        Recently updated
      </h2>
      <ul aria-label="Recently updated" className="divide-y border-y">
        {books.map((book) => (
          <li key={book.id} className="flex items-center gap-3 py-2.5">
            <BookCover book={book} sizes="thumb" className="w-8" />
            <div className="min-w-0 flex-1">
              <Link to={`/books/${book.id}`} className="block truncate text-sm font-medium hover:text-brand">
                {book.title}
              </Link>
              <p className="truncate text-xs text-muted-foreground">{book.authors.join(', ')}</p>
            </div>
            <StatusBadge status={book.status} className="hidden sm:inline-flex" />
          </li>
        ))}
      </ul>
    </section>
  );
}

function goalPace(g: GoalProgress): string {
  if (g.done >= g.goal) return 'Goal reached. Anything more is a bonus.';
  const diff = g.done - g.expectedByNow;
  if (diff > 0) return `${diff} book${diff === 1 ? '' : 's'} ahead of an even pace.`;
  if (diff < 0) return `${-diff} book${diff === -1 ? '' : 's'} behind an even pace.`;
  return 'Right on pace.';
}

function ReadingGoal({ progress, year }: { progress: GoalProgress; year: string }) {
  return (
    <section aria-labelledby="goal-heading" className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="goal-heading" className="eyebrow">
          {year} reading goal
        </h2>
        <Link to="/settings" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Change goal
        </Link>
      </div>
      <p className="text-sm">
        <span className="font-medium tabular-nums">
          {progress.done} of {progress.goal}
        </span>{' '}
        books finished. {goalPace(progress)}
      </p>
      <ProgressBar value={progress.percent} label={`${year} reading goal`} />
    </section>
  );
}

export function DashboardPage() {
  const books = useAllBooks();
  const settings = useSettings();
  const today = todayLocal();
  const data = useMemo(() => (books ? buildDashboard(books, today) : undefined), [books, today]);
  const goal = data ? readingGoalProgress(data.completedThisYear, settings?.readingGoal ?? 0, today) : undefined;
  const eyebrow = todayHeading();

  if (!data) {
    return (
      <>
        <PageHeader title="Dashboard" eyebrow={eyebrow} />
        <LoadingState rows={5} variant="shelf" />
      </>
    );
  }

  if (data.counts.total === 0) {
    return (
      <>
        <PageHeader title="Dashboard" eyebrow={eyebrow} description="A quiet place for everything you read." />
        <EmptyState
          icon={BookOpenText}
          title="Your shelf is empty"
          description="Add the book on your bedside table, or bring in a backup you exported earlier."
          action={
            <>
              <Button asChild variant="brand">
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
  const summary =
    counts.reading === 0
      ? `${counts.total} book${counts.total === 1 ? '' : 's'} on your shelves.`
      : `${counts.reading} book${counts.reading === 1 ? '' : 's'} open, ${data.completedThisYear} finished this year.`;

  return (
    <>
      <PageHeader title="Dashboard" eyebrow={eyebrow} description={summary} />
      <div className="grid gap-12">
        <NowReading books={data.currentlyReading} />

        <section aria-label="Library stats" className="grid grid-cols-2 border-y sm:grid-cols-4">
          <Stat label="Total books" value={counts.total} to="/books" hint={`${data.favourites} favourite${data.favourites === 1 ? '' : 's'}`} />
          <Stat label="Currently reading" value={counts.reading} to="/reading" hint={counts.on_hold ? `${counts.on_hold} on hold` : undefined} />
          <Stat label="Completed" value={counts.completed} to="/completed" hint={`${data.completedThisYear} this year`} />
          <Stat label="Want to read" value={counts.want_to_read} to="/want-to-read" hint={counts.dropped ? `${counts.dropped} dropped` : undefined} />
        </section>

        {goal && <ReadingGoal progress={goal} year={today.slice(0, 4)} />}

        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
          <RecentShelf books={data.recentlyAdded} />
          <RecentlyUpdated books={data.recentlyUpdated} />
        </div>

        <p className="text-xs text-muted-foreground">
          Everything lives in this browser. Export a backup from{' '}
          <Link to="/settings" className="underline decoration-brand/50 underline-offset-4 hover:decoration-brand">
            Settings
          </Link>{' '}
          now and then.
        </p>
      </div>
    </>
  );
}
