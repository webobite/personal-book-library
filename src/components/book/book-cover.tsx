import { useState } from 'react';
import type { Book } from '@/domain/types';
import { useCoverUrl } from '@/hooks/use-books';
import { cn } from '@/lib/utils';

function hueFor(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

/** A generated cloth-bound look for books without a cover image. */
function PlaceholderCover({ title, author }: { title: string; author: string }) {
  const hue = hueFor(title);
  return (
    <div
      className="flex h-full w-full flex-col justify-between p-3 text-left"
      style={{ background: `oklch(0.42 0.06 ${hue})`, color: `oklch(0.95 0.02 ${hue})` }}
    >
      <span className="line-clamp-4 font-serif text-sm leading-snug font-semibold">{title}</span>
      <span className="line-clamp-2 text-[11px] opacity-80">{author}</span>
    </div>
  );
}

export function BookCover({
  book,
  className,
  sizes = 'card',
}: {
  book: Pick<Book, 'title' | 'authors' | 'cover'>;
  className?: string;
  sizes?: 'card' | 'thumb' | 'hero';
}) {
  const url = useCoverUrl(book.cover);
  const [failedUrl, setFailedUrl] = useState<string>();
  const failed = url !== undefined && failedUrl === url;

  return (
    <div
      className={cn(
        'relative aspect-[2/3] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-black/5 dark:ring-white/10',
        sizes === 'thumb' && 'w-12 rounded-sm',
        className,
      )}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={`Cover of ${book.title}`}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(url)}
        />
      ) : sizes === 'thumb' ? (
        <div className="h-full w-full" style={{ background: `oklch(0.42 0.06 ${hueFor(book.title)})` }} aria-hidden />
      ) : (
        <PlaceholderCover title={book.title} author={book.authors[0] ?? ''} />
      )}
    </div>
  );
}
