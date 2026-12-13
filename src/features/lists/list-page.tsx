import { ArrowDown, ArrowLeft, ArrowUp, Copy, Link2Off, Pencil, Plus, Share2, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Field, fieldAria } from '@/components/common/field';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { BookPicker } from '@/features/online/book-picker';
import { RequireOnline, SnapshotRow } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { onlineErrorMessage } from '@/online/errors';
import {
  addListItems,
  deleteList,
  getMyList,
  removeListItem,
  reorderListItems,
  shareLink,
  shareList,
  unshareList,
  updateList,
  updateListItemNote,
  validateListTitle,
  type ReadingList,
  type ReadingListItem,
} from '@/online/lists';
import { snapshotOf } from '@/online/snapshot';

const LIST_ITEM_LIMIT = 500;

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Link copied');
  } catch {
    toast.error("Couldn't copy. Select the link and copy it yourself.");
  }
}

function EditListForm({ list, onDone }: { list: ReadingList; onDone: (saved: boolean) => void }) {
  const [title, setTitle] = useState(list.title);
  const [description, setDescription] = useState(list.description);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validateListTitle(title);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await updateList(list.id, title, description);
      onDone(true);
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form className="grid gap-3" onSubmit={submit} noValidate>
          <Field id="edit-list-title" label="Title" error={error} required>
            <Input
              {...fieldAria('edit-list-title', error)}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field id="edit-list-description" label="Description">
            <Textarea
              id="edit-list-description"
              maxLength={2000}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={() => onDone(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function SharePanel({ list, onChange }: { list: ReadingList; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      onChange();
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!list.shareSlug) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <p className="text-sm text-muted-foreground">
            Only you can see this list. Share it to get a link anyone can open, no account needed.
          </p>
          <Button disabled={busy} onClick={() => void act(async () => copy(shareLink(await shareList(list.id))))}>
            <Share2 aria-hidden />
            Share with a link
          </Button>
        </CardContent>
      </Card>
    );
  }
  const link = shareLink(list.shareSlug);
  return (
    <Card>
      <CardContent className="grid gap-3 pt-6">
        <p className="text-sm">
          Anyone with this link can see the list's books, notes and your display name. They can't see your email or your library.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input readOnly value={link} aria-label="Share link" className="min-w-0 flex-1" onFocus={(e) => e.target.select()} />
          <Button variant="outline" onClick={() => void copy(link)}>
            <Copy aria-hidden />
            Copy link
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" disabled={busy}>
                <Link2Off aria-hidden />
                Stop sharing
              </Button>
            }
            title="Stop sharing this list?"
            description="The link stops working. If you share it again later, it gets a new link."
            confirmLabel="Stop sharing"
            onConfirm={() => act(() => unshareList(list.id))}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function ItemRow({
  item,
  first,
  last,
  onMove,
  onChanged,
}: {
  item: ReadingListItem;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(item.note);
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      onChanged();
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border bg-card p-3">
      <SnapshotRow book={item}>
        {editing ? (
          <form
            className="mt-2 grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                await updateListItemNote(item.id, note);
                setEditing(false);
              });
            }}
          >
            <Textarea
              aria-label={`Note for ${item.title}`}
              maxLength={1000}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy}>
                Save note
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setNote(item.note);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          item.note && <p className="mt-2 whitespace-pre-wrap text-sm">{item.note}</p>
        )}
      </SnapshotRow>
      {!editing && (
        <div className="mt-2 flex flex-wrap justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            {item.note ? 'Edit note' : 'Add a note'}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={first || busy}
            aria-label={`Move ${item.title} up`}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={last || busy}
            aria-label={`Move ${item.title} down`}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={busy}
            aria-label={`Remove ${item.title}`}
            onClick={() => void act(() => removeListItem(item.id))}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}
    </li>
  );
}

function ListDetail({ id }: { id: string }) {
  const navigate = useNavigate();
  const remote = useRemote(() => getMyList(id), [id]);
  const [editing, setEditing] = useState(false);

  if (remote.loading) return <LoadingState rows={4} />;
  if (remote.error)
    return (
      <ErrorState
        title="Couldn't load this list"
        description={remote.error}
        action={
          <Button variant="outline" onClick={() => void remote.reload()}>
            Try again
          </Button>
        }
      />
    );
  if (!remote.data)
    return (
      <EmptyState
        icon={X}
        title="List not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link to="/lists">Back to lists</Link>
          </Button>
        }
      />
    );

  const { list, items } = remote.data;
  const reload = () => void remote.reload();

  async function move(index: number, dir: -1 | 1) {
    const ids = items.map((i) => i.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(index + dir, 0, moved);
    try {
      await reorderListItems(ids);
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    }
    reload();
  }

  return (
    <>
      <PageHeader
        title={list.title}
        description={list.description || undefined}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to="/lists">
                <ArrowLeft aria-hidden />
                All lists
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              Edit
            </Button>
            <ConfirmDialog
              trigger={
                <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                  <Trash2 aria-hidden />
                  Delete
                </Button>
              }
              title="Delete this list?"
              description="The list and its notes are deleted, and its share link stops working. Your own library isn't touched."
              confirmLabel="Delete list"
              destructive
              onConfirm={async () => {
                try {
                  await deleteList(list.id);
                  navigate('/lists');
                } catch (err) {
                  toast.error(onlineErrorMessage(err));
                }
              }}
            />
          </>
        }
      />
      <div className="grid max-w-3xl gap-4">
        {editing && (
          <EditListForm
            list={list}
            onDone={(saved) => {
              setEditing(false);
              if (saved) reload();
            }}
          />
        )}
        <SharePanel list={list} onChange={reload} />
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {items.length} {items.length === 1 ? 'book' : 'books'}
          </h2>
          <BookPicker
            multiple
            title="Add books from your library"
            confirmLabel="Add to list"
            exclude={items.map((i) => i.isbn ?? i.title)}
            trigger={
              <Button size="sm" disabled={items.length >= LIST_ITEM_LIMIT}>
                <Plus aria-hidden />
                Add books
              </Button>
            }
            onPick={async (books) => {
              try {
                await addListItems(list.id, books.slice(0, LIST_ITEM_LIMIT - items.length).map(snapshotOf), items.length);
              } catch (err) {
                toast.error(onlineErrorMessage(err));
              }
              reload();
            }}
          />
        </div>
        {items.length === 0 ? (
          <EmptyState
            icon={Plus}
            title="No books in this list yet"
            description="Add books from your library, then add a note on why each one is worth reading."
          />
        ) : (
          <ol className="grid gap-2">
            {items.map((item, index) => (
              <ItemRow
                key={item.id}
                item={item}
                first={index === 0}
                last={index === items.length - 1}
                onMove={(dir) => void move(index, dir)}
                onChanged={reload}
              />
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

export function ListPage() {
  const { listId } = useParams();
  return (
    <RequireOnline what="Recommendation lists" needsProfile>
      {() => (listId ? <ListDetail id={listId} /> : null)}
    </RequireOnline>
  );
}
