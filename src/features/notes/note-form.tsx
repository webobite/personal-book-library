import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Field, fieldAria } from '@/components/common/field';
import { Segmented } from '@/components/common/segmented';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { addNote, updateNote } from '@/data/notes';
import { StorageError, errorMessage } from '@/data/errors';
import { formatDuration, parseDuration } from '@/domain/duration';
import { NOTE_TEXT_MAX, type NoteInput } from '@/domain/note.schema';
import type { Book, BookNote, NoteKind } from '@/domain/types';

function initialLocation(book: Book, note?: BookNote): string {
  if (!note) return '';
  if (book.format === 'audiobook') return note.positionSec !== undefined ? toClock(note.positionSec) : '';
  return note.page !== undefined ? String(note.page) : '';
}

function toClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Add or edit a note or quote. Pages for print and eBooks, a time for audiobooks. */
export function NoteForm({ book, note, onDone }: { book: Book; note?: BookNote; onDone: () => void }) {
  const id = useId();
  const audio = book.format === 'audiobook';
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? 'note');
  const [text, setText] = useState(note?.text ?? '');
  const [location, setLocation] = useState(initialLocation(book, note));
  const [errors, setErrors] = useState<{ text?: string; location?: string }>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!text.trim()) next.text = 'Write something first.';
    else if (text.trim().length > NOTE_TEXT_MAX) next.text = `Keep it under ${NOTE_TEXT_MAX.toLocaleString()} characters.`;

    const input: NoteInput = { kind, text };
    const loc = location.trim();
    if (loc) {
      if (audio) {
        const sec = parseDuration(loc);
        if (sec === undefined) next.location = 'Use hours and minutes, like 1:25.';
        else input.positionSec = sec;
      } else if (!/^\d+$/.test(loc) || Number(loc) < 1) {
        next.location = 'Use a page number, like 42.';
      } else {
        input.page = Number(loc);
      }
    }
    setErrors(next);
    if (next.text || next.location) return;

    setSaving(true);
    try {
      if (note) await updateNote(note.id, input);
      else await addNote(book.id, input);
      toast.success(note ? 'Saved your changes' : kind === 'quote' ? 'Quote added' : 'Note added');
      onDone();
    } catch (error) {
      if (error instanceof StorageError && error.reason === 'invalid') {
        const message = error.message;
        if (/page|time|audiobook/i.test(message)) setErrors({ location: message });
        else setErrors({ text: message });
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  };

  const textId = `${id}-text`;
  const locId = `${id}-location`;
  const locHint = audio
    ? `Optional. Hours and minutes, like 1:25${book.totalDurationSec ? ` (length ${formatDuration(book.totalDurationSec)})` : ''}.`
    : `Optional${book.totalPages ? `, 1 to ${book.totalPages}` : ''}.`;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-3 rounded-lg border bg-card p-4 shadow-[var(--shadow-paper)]" aria-label={note ? 'Edit note' : 'New note'}>
      <Segmented
        label="Type"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'note', label: 'Note' },
          { value: 'quote', label: 'Quote' },
        ]}
      />
      <Field id={textId} label={kind === 'quote' ? 'Quote' : 'Note'} error={errors.text} required>
        <Textarea
          {...fieldAria(textId, errors.text)}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === 'quote' ? 'The passage, word for word' : 'What struck you?'}
        />
      </Field>
      <Field id={locId} label={audio ? 'Time' : 'Page'} error={errors.location} hint={locHint}>
        <Input
          {...fieldAria(locId, errors.location, true)}
          inputMode={audio ? 'text' : 'numeric'}
          className="w-32"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {note ? 'Save note' : kind === 'quote' ? 'Add quote' : 'Add note'}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
