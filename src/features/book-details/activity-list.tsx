import { formatTimestamp } from '@/domain/dates';
import { formatDuration } from '@/domain/duration';
import { STATUS_LABELS } from '@/domain/labels';
import type { ReadingActivity } from '@/domain/types';
import { useActivity } from '@/hooks/use-books';

function describe(entry: ReadingActivity): string {
  if (entry.kind === 'status') return `${STATUS_LABELS[entry.from]} → ${STATUS_LABELS[entry.to]}`;
  const fmt = (v: number) => (entry.unit === 'second' ? formatDuration(v) : `p. ${v}`);
  const verb = entry.to < entry.from ? 'Corrected' : 'Read';
  return `${verb} ${fmt(entry.from)} → ${fmt(entry.to)}`;
}

export function ActivityList({ bookId }: { bookId: string }) {
  const activity = useActivity(bookId, 10);
  return (
    <section aria-labelledby="activity-heading" className="grid gap-3">
      <h2 id="activity-heading" className="text-sm font-semibold">
        Recent updates
      </h2>
      {activity === undefined ? null : activity.length === 0 ? (
        <p className="text-sm text-muted-foreground">No updates yet. Progress and status changes will show here.</p>
      ) : (
        <ol className="grid gap-2">
          {activity.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
              <span>{describe(entry)}</span>
              <time dateTime={entry.at} className="text-xs text-muted-foreground">
                {formatTimestamp(entry.at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
