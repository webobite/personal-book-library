import type { LucideIcon } from 'lucide-react';
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** An empty shelf drawn in CSS: three leaning spines and a plank. */
function EmptyShelfArt({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="relative mb-6 h-20 w-40" aria-hidden>
      <div className="absolute bottom-1.5 left-9 h-14 w-4 rounded-[2px] bg-[oklch(0.47_0.12_40)] shadow-[var(--shadow-book)]" />
      <div className="absolute bottom-1.5 left-[3.4rem] h-16 w-5 rounded-[2px] bg-[oklch(0.36_0.06_165)] shadow-[var(--shadow-book)]" />
      <div className="absolute bottom-1.5 left-[4.9rem] h-12 w-4 origin-bottom-left rotate-[14deg] rounded-[2px] bg-[oklch(0.72_0.12_78)] shadow-[var(--shadow-book)]" />
      <div className="absolute inset-x-0 bottom-0 h-1.5 rounded-full bg-shelf" />
      <div className="absolute right-3 bottom-4 grid size-9 place-items-center rounded-full border bg-card text-muted-foreground shadow-[var(--shadow-paper)]">
        <Icon className="size-4" />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-input bg-card/50 px-6 py-14 text-center',
        className,
      )}
    >
      <EmptyShelfArt icon={icon} />
      <h2 className="font-serif text-2xl leading-tight font-normal">{title}</h2>
      {description && <p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <AlertTriangle className="mb-3 size-8 text-destructive" aria-hidden />
      <h2 className="font-serif text-2xl font-normal">{title}</h2>
      {description && <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/**
 * Loading placeholder. `shelf` is shaped like a row of books so the layout doesn't
 * jump when data arrives; `rows` suits forms and detail screens.
 */
export function LoadingState({ rows = 3, variant = 'rows' }: { rows?: number; variant?: 'rows' | 'shelf' }) {
  if (variant === 'rows') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: Math.max(rows, 2) }, (_, i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="aspect-[2/3] w-full rounded-[2px_4px_4px_2px]" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
