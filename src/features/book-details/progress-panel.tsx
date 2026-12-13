import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ProgressBar } from '@/components/book/progress-bar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { logProgress, setStatus } from '@/data/books';
import { errorMessage } from '@/data/errors';
import { formatTimestamp } from '@/domain/dates';
import { joinDuration, splitDuration } from '@/domain/duration';
import { displayPercent, progressCurrent, progressLabel, progressPercent, progressUnit } from '@/domain/progress';
import { reachedEnd } from '@/domain/status';
import type { Book } from '@/domain/types';

export function ProgressPanel({ book }: { book: Book }) {
  const isAudio = progressUnit(book.format) === 'second';
  const current = progressCurrent(book);
  const split = splitDuration(current);
  const [page, setPage] = useState(String(current));
  const [hours, setHours] = useState(String(split.h));
  const [minutes, setMinutes] = useState(String(split.m));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const value = isAudio ? joinDuration(Number(hours || 0), Number(minutes || 0), 0) : Number(page);
    if (isAudio && Number(minutes || 0) >= 60) {
      setError('Minutes must be under 60.');
      return;
    }
    setSaving(true);
    try {
      const updated = await logProgress(book.id, value);
      setError(undefined);
      if (reachedEnd(updated)) {
        toast('You reached the end.', {
          action: { label: 'Mark as completed', onClick: () => void setStatus(book.id, 'completed') },
        });
      } else {
        toast.success('Progress saved');
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function complete() {
    try {
      await setStatus(book.id, 'completed');
      toast.success('Marked as completed');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const pct = displayPercent(book);

  return (
    <section aria-labelledby="progress-heading" className="grid gap-3 rounded-lg border bg-card p-4 shadow-[var(--shadow-paper)] sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="progress-heading" className="eyebrow">
          Progress
        </h2>
        <span className="font-serif text-3xl font-light tabular-nums">{pct}%</span>
      </div>
      <ProgressBar value={progressPercent(book)} label={`${pct}% read`} />
      <p className="text-sm text-muted-foreground">
        {progressLabel(book)}
        {book.lastProgressAt && <> · updated {formatTimestamp(book.lastProgressAt)}</>}
      </p>

      <form onSubmit={save} className="mt-1 flex flex-wrap items-end gap-2" noValidate>
        {isAudio ? (
          <>
            <label className="grid gap-1 text-xs font-medium">
              Hours
              <Input className="w-20" type="number" inputMode="numeric" min={0} value={hours} onChange={(e) => setHours(e.target.value)} />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Minutes
              <Input className="w-20" type="number" inputMode="numeric" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
          </>
        ) : (
          <label className="grid gap-1 text-xs font-medium">
            Current page
            <Input className="w-28" type="number" inputMode="numeric" min={0} max={book.totalPages} value={page} onChange={(e) => setPage(e.target.value)} />
          </label>
        )}
        <Button type="submit" variant="secondary" disabled={saving}>
          {saving ? 'Saving…' : 'Update'}
        </Button>
        {book.status !== 'completed' && (
          <Button type="button" variant="ghost" onClick={() => void complete()}>
            <CheckCircle2 aria-hidden />
            Mark completed
          </Button>
        )}
      </form>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
