import { Check } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { BookCover } from '@/components/book/book-cover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { EMPTY_FILTERS, queryLibrary } from '@/domain/library-query';
import type { Book } from '@/domain/types';
import { useAllBooks } from '@/hooks/use-books';
import { cn } from '@/lib/utils';

/** Pick one or more books from your own library. */
export function BookPicker({
  trigger,
  title,
  multiple = false,
  confirmLabel = 'Add',
  exclude = [],
  onPick,
}: {
  trigger: ReactNode;
  title: string;
  multiple?: boolean;
  confirmLabel?: string;
  /** ISBNs or titles already chosen, shown as added. */
  exclude?: string[];
  onPick: (books: Book[]) => void | Promise<void>;
}) {
  const books = useAllBooks();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const excluded = useMemo(() => new Set(exclude), [exclude]);
  const shown = useMemo(() => queryLibrary(books ?? [], { ...EMPTY_FILTERS, search }, 'title').slice(0, 200), [books, search]);

  async function finish(picked: Book[]) {
    await onPick(picked);
    setOpen(false);
    setChosen([]);
    setSearch('');
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-3 px-4 py-5 sm:max-w-md">
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>
          Only the title, authors, ISBN and a cover link are shared, never your notes or progress.
        </SheetDescription>
        <Input
          aria-label="Search your books"
          placeholder="Search title, author or ISBN"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <ul className="-mx-1 flex-1 space-y-1 overflow-y-auto px-1" aria-label="Your books">
          {books && shown.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">No books match.</li>}
          {shown.map((book) => {
            const already = excluded.has(book.isbn ?? '') || excluded.has(book.title);
            const selected = chosen.includes(book.id);
            return (
              <li key={book.id}>
                <button
                  type="button"
                  disabled={already}
                  aria-pressed={multiple ? selected : undefined}
                  onClick={() => {
                    if (!multiple) void finish([book]);
                    else setChosen((c) => (selected ? c.filter((id) => id !== book.id) : [...c, book.id]));
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-accent disabled:opacity-50',
                    selected && 'bg-accent',
                  )}
                >
                  <BookCover book={book} sizes="thumb" className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{book.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {already ? 'Already added' : book.authors.join(', ')}
                    </span>
                  </span>
                  {selected && <Check className="size-4 text-primary" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
        {multiple && (
          <Button disabled={chosen.length === 0} onClick={() => void finish((books ?? []).filter((b) => chosen.includes(b.id)))}>
            {confirmLabel} {chosen.length > 0 ? `(${chosen.length})` : ''}
          </Button>
        )}
      </SheetContent>
    </Sheet>
  );
}
