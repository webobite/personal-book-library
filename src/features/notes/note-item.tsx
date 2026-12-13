import { Pencil, Quote, StickyNote, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { formatTimestamp } from '@/domain/dates';
import type { BookNote } from '@/domain/types';
import { noteLocation } from './note-location';

/** One note or quote. Text is always rendered as plain text. */
export function NoteItem({
  note,
  heading,
  onEdit,
  onDelete,
}: {
  note: BookNote;
  heading?: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const where = noteLocation(note);
  const Icon = note.kind === 'quote' ? Quote : StickyNote;
  const label = note.kind === 'quote' ? 'Quote' : 'Note';
  return (
    <li className="grid gap-2 rounded-lg border bg-card p-4 shadow-[var(--shadow-paper)]" aria-label={`${label}${where ? `, ${where}` : ''}`}>
      {heading}
      {note.kind === 'quote' ? (
        <blockquote className="border-l-2 border-primary/40 pl-3 font-serif text-[15px] leading-relaxed whitespace-pre-wrap">
          {note.text}
        </blockquote>
      ) : (
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{note.text}</p>
      )}
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Icon className="size-3.5" aria-hidden />
          {label}
          {where ? ` · ${where}` : ''} · {formatTimestamp(note.updatedAt)}
        </span>
        {(onEdit || onDelete) && (
          <span className="flex gap-1">
            {onEdit && (
              <Button variant="ghost" size="icon" className="size-7" aria-label={`Edit ${label.toLowerCase()}`} onClick={onEdit}>
                <Pencil className="size-3.5" />
              </Button>
            )}
            {onDelete && (
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="icon" className="size-7" aria-label={`Delete ${label.toLowerCase()}`}>
                    <Trash2 className="size-3.5" />
                  </Button>
                }
                title={`Delete this ${label.toLowerCase()}?`}
                description="It can't be undone unless you have a backup."
                confirmLabel={`Delete ${label.toLowerCase()}`}
                destructive
                onConfirm={onDelete}
              />
            )}
          </span>
        )}
      </div>
    </li>
  );
}
