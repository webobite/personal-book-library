import { useState } from 'react';
import type { Book } from '@/domain/types';
import { useCoverUrl } from '@/hooks/use-books';
import { cn } from '@/lib/utils';
import { clothFor } from './cloth';

/**
 * A typeset cover for books without an image, in the manner of a cloth-bound
 * edition: title in the serif, a thin rule, author in small caps. Colours come
 * from a fixed set of book-cloth shades so a shelf never turns into a rainbow.
 */
function TypesetCover({ title, author }: { title: string; author: string }) {
  const cloth = clothFor(title);
  return (
    <div
      className="flex h-full w-full flex-col justify-between px-[10%] pt-[12%] pb-[9%] text-left"
      style={{ background: cloth.bg, color: cloth.ink }}
    >
      <div className="grid gap-[0.6em]">
        <span className="line-clamp-5 font-serif text-[clamp(0.8rem,7cqw+0.2rem,1.35rem)] leading-[1.1] font-medium text-balance">
          {title}
        </span>
        <span className="block h-px w-8 opacity-60" style={{ background: cloth.ink }} aria-hidden />
      </div>
      <span className="line-clamp-2 text-[clamp(0.55rem,4cqw,0.75rem)] font-semibold tracking-[0.12em] uppercase opacity-85">
        {author}
      </span>
    </div>
  );
}

export function BookCover({
  book,
  className,
  sizes = 'card',
  lift = false,
}: {
  book: Pick<Book, 'title' | 'authors' | 'cover'>;
  className?: string;
  sizes?: 'card' | 'thumb' | 'hero';
  /** Raise the book slightly on hover, as if picked off the shelf. */
  lift?: boolean;
}) {
  const url = useCoverUrl(book.cover);
  const [failedUrl, setFailedUrl] = useState<string>();
  const failed = url !== undefined && failedUrl === url;

  return (
    <div
      className={cn(
        'book-object relative aspect-[2/3] overflow-hidden bg-muted [container-type:inline-size]',
        lift && 'can-lift',
        sizes === 'thumb' && 'w-11',
        className,
      )}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={`Cover of ${book.title}`}
          className="h-full w-full object-cover"
          loading={sizes === 'hero' ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(url)}
        />
      ) : sizes === 'thumb' ? (
        <div className="h-full w-full" style={{ background: clothFor(book.title).bg }} aria-hidden />
      ) : (
        <TypesetCover title={book.title} author={book.authors[0] ?? ''} />
      )}
    </div>
  );
}
