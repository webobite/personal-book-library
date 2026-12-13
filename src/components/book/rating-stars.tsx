import { Star } from 'lucide-react';
import type { Rating } from '@/domain/types';
import { cn } from '@/lib/utils';

const STARS = [1, 2, 3, 4, 5] as const;

/** Read-only stars, or interactive when `onChange` is given. Clicking the current rating clears it. */
export function RatingStars({
  value,
  onChange,
  size = 'sm',
}: {
  value: Rating | undefined;
  onChange?: (rating: Rating | undefined) => void;
  size?: 'sm' | 'md';
}) {
  const iconClass = size === 'md' ? 'size-5' : 'size-3.5';
  if (!onChange) {
    if (!value) return null;
    return (
      <span className="inline-flex items-center gap-0.5" aria-label={`Rated ${value} out of 5`} role="img">
        {STARS.map((n) => (
          <Star key={n} className={cn(iconClass, n <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} aria-hidden />
        ))}
      </span>
    );
  }
  return (
    <div role="radiogroup" aria-label="Rating" className="inline-flex items-center gap-0.5">
      {STARS.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(value === n ? undefined : n)}
          className="rounded-sm p-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Star
            className={cn(
              iconClass,
              'transition-colors',
              value && n <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/50 hover:text-amber-400',
            )}
            aria-hidden
          />
        </button>
      ))}
    </div>
  );
}
