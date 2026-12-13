import { STATUS_LABELS } from '@/domain/labels';
import { READING_STATUSES, type ReadingStatus } from '@/domain/types';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';

export const STATUS_TEXT_CLASS: Record<ReadingStatus, string> = {
  want_to_read: 'text-status-want',
  reading: 'text-status-reading',
  completed: 'text-status-completed',
  on_hold: 'text-status-on-hold',
  dropped: 'text-status-dropped',
};

const DOT_CLASS: Record<ReadingStatus, string> = {
  want_to_read: 'bg-status-want',
  reading: 'bg-status-reading',
  completed: 'bg-status-completed',
  on_hold: 'bg-status-on-hold',
  dropped: 'bg-status-dropped',
};

export function StatusBadge({ status, className }: { status: ReadingStatus; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', STATUS_TEXT_CLASS[status], className)}>
      <span className={cn('size-1.5 rounded-full', DOT_CLASS[status])} aria-hidden />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function StatusSelect({
  value,
  onChange,
  id,
  className,
  label = 'Reading status',
}: {
  value: ReadingStatus;
  onChange: (status: ReadingStatus) => void;
  id?: string;
  className?: string;
  label?: string;
}) {
  return (
    <NativeSelect
      id={id}
      aria-label={label}
      value={value}
      className={className}
      onChange={(e) => onChange(e.target.value as ReadingStatus)}
    >
      {READING_STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABELS[s]}
        </option>
      ))}
    </NativeSelect>
  );
}
