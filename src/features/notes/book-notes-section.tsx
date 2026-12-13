import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/data/errors';
import { deleteNote } from '@/data/notes';
import type { Book } from '@/domain/types';
import { useBookNotes } from '@/hooks/use-notes';
import { NoteForm } from './note-form';
import { NoteItem } from './note-item';

export function BookNotesSection({ book }: { book: Book }) {
  const notes = useBookNotes(book.id);
  const [editing, setEditing] = useState<string | 'new' | null>(null);

  const remove = async (id: string) => {
    try {
      await deleteNote(id);
      toast.success('Deleted');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <section aria-labelledby="notes-heading" className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="notes-heading" className="text-sm font-semibold">
          Notes and quotes{notes && notes.length > 0 ? ` (${notes.length})` : ''}
        </h2>
        {editing !== 'new' && (
          <Button variant="outline" size="sm" onClick={() => setEditing('new')}>
            <Plus aria-hidden />
            Add note or quote
          </Button>
        )}
      </div>
      {editing === 'new' && <NoteForm book={book} onDone={() => setEditing(null)} />}
      {notes && notes.length === 0 && editing !== 'new' && (
        <p className="text-sm text-muted-foreground">Keep the ideas and lines you want to remember from this book here.</p>
      )}
      {notes && notes.length > 0 && (
        <ul className="grid gap-3">
          {notes.map((note) =>
            editing === note.id ? (
              <li key={note.id}>
                <NoteForm book={book} note={note} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <NoteItem key={note.id} note={note} onEdit={() => setEditing(note.id)} onDelete={() => void remove(note.id)} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}
