import { Link } from 'react-router-dom';
import { clothFor, hashText } from '@/components/book/cloth';
import { STATUS_LABELS } from '@/domain/labels';
import type { Book } from '@/domain/types';

/** Thicker books get thicker spines, within limits a shelf can show. */
function spineWidth(book: Book): number {
  const pages = book.totalPages ?? 280;
  return Math.round(Math.min(58, Math.max(26, pages / 11)));
}

/** Heights vary a little, as real editions do, but stay stable for each title. */
function spineHeight(book: Book): number {
  return 78 + (hashText(book.title + book.id) % 22);
}

/**
 * Books shown spine-out on shelves, the way you scan a real bookcase. Each
 * spine is a link to the book; the plank under each row is drawn by the
 * spines' own bottom borders so rows wrap naturally on any screen width.
 */
export function SpineShelf({ books, label }: { books: Book[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap items-end gap-y-10 px-1 pt-4">
      {books.map((book) => {
        const cloth = clothFor(book.title);
        const author = book.authors[0] ?? '';
        const names = author.split(' ');
        const surname = names.pop() ?? '';
        const forenames = names.join(' ');
        return (
          <li key={book.id} className="flex h-60 items-end border-b-[7px] border-shelf px-[1.5px] sm:h-64">
            <Link
              to={`/books/${book.id}`}
              title={`${book.title}${author ? ` · ${author}` : ''}`}
              className="book-object group/spine relative flex flex-col items-center justify-between overflow-hidden py-3 transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-2 focus-visible:-translate-y-2"
              style={{ width: spineWidth(book), height: `${spineHeight(book)}%`, background: cloth.bg, color: cloth.ink }}
            >
              <span className="block h-px w-3/5 opacity-50" style={{ background: cloth.ink }} aria-hidden />
              <span className="line-clamp-2 max-h-[78%] font-serif text-[0.8125rem] leading-tight [writing-mode:vertical-rl]">
                {book.title}
              </span>
              {/* The link's name reads "Title by Author, Status"; only the title and surname are printed on the spine. */}
              {author && <span className="sr-only"> by {forenames ? `${forenames} ` : ''}</span>}
              <span className="max-h-[18%] overflow-hidden text-[0.5625rem] font-semibold tracking-[0.1em] uppercase opacity-80 [writing-mode:vertical-rl]">
                {surname}
              </span>
              <span className="sr-only">, {STATUS_LABELS[book.status]}</span>
              {book.favourite && <span className="absolute top-0 right-1 h-3 w-1.5 bg-brand" aria-hidden />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
