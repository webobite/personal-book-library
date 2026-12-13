import { cn } from '@/lib/utils';

/** A small single-choice control built from buttons with aria-pressed. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border bg-muted p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-[calc(var(--radius)-1px)] px-3 py-1.5 text-sm text-muted-foreground transition-[color,background-color,box-shadow] duration-200 hover:text-foreground',
            value === option.value && 'bg-card font-medium text-foreground shadow-[var(--shadow-paper)]',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
