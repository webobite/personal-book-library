import { NotebookPen, Search, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Segmented } from '@/components/common/segmented';
import { EmptyState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { queryNotes, type NoteKindFilter } from '@/domain/notes-query';
import { useAllBooks } from '@/hooks/use-books';
import { useAllNotes } from '@/hooks/use-notes';
import { NoteItem } from './note-item';

export function NotesPage() {
  const notes = useAllNotes();
  const books = useAllBooks();
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<NoteKindFilter>('all');
  const all = useMemo(() => (notes && books ? queryNotes(notes, books, '', 'all') : undefined), [notes, books]);
  const visible = useMemo(() => (notes && books ? queryNotes(notes, books, search, kind) : []), [notes, books, search, kind]);

  const header = (
    <PageHeader
      title="Notes & Quotes"
      description={all && all.length > 0 ? `${all.length} saved across your books` : 'Everything you saved while reading.'}
    />
  );

  if (!all) {
    return (
      <>
        {header}
        <LoadingState rows={3} />
      </>
    );
  }

  if (all.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={NotebookPen}
          title="No notes or quotes yet"
          description="Open a book and use Add note or quote to save an idea or a line you liked."
          action={
            <Button asChild variant="outline">
              <Link to="/books">Go to My Books</Link>
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      {header}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Search notes and quotes"
            placeholder="Search notes, quotes, titles or authors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Segmented
          label="Show"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'All' },
            { value: 'note', label: 'Notes' },
            { value: 'quote', label: 'Quotes' },
          ]}
        />
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {visible.length} shown
      </p>
      {visible.length === 0 ? (
        <EmptyState icon={SearchX} title="Nothing matches" description="Try other words, or show all kinds." />
      ) : (
        <ul aria-label="Saved notes and quotes" className="grid gap-3 md:grid-cols-2">
          {visible.map(({ note, book }) => (
            <NoteItem
              key={note.id}
              note={note}
              heading={
                <Link to={`/books/${book.id}`} className="text-sm font-medium hover:underline">
                  {book.title}
                  <span className="font-normal text-muted-foreground"> · {book.authors[0]}</span>
                </Link>
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}
