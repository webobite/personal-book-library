import { ListPlus, Share2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Field, fieldAria } from '@/components/common/field';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RequireOnline, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { onlineErrorMessage } from '@/online/errors';
import { createList, listMyLists, validateListTitle } from '@/online/lists';

function NewListForm({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validateListTitle(title);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const list = await createList(title, description);
      onDone();
      navigate(`/lists/${list.id}`);
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>New list</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3" onSubmit={submit} noValidate>
          <Field id="list-title" label="Title" error={error} required>
            <Input
              {...fieldAria('list-title', error)}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Books to start with psychology"
            />
          </Field>
          <Field id="list-description" label="Description" hint="Optional. Who it's for, or why these books.">
            <Textarea
              {...fieldAria('list-description', undefined, true)}
              maxLength={2000}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? 'Creating…' : 'Create list'}
            </Button>
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Lists() {
  const lists = useRemote(listMyLists, []);
  const [creating, setCreating] = useState(false);

  return (
    <div className="grid gap-4">
      {creating ? (
        <NewListForm onDone={() => setCreating(false)} />
      ) : (
        <Button className="justify-self-start" onClick={() => setCreating(true)}>
          <ListPlus aria-hidden />
          New list
        </Button>
      )}
      {lists.loading && <LoadingState rows={3} />}
      {lists.error && (
        <ErrorState
          title="Couldn't load your lists"
          description={lists.error}
          action={
            <Button variant="outline" onClick={() => void lists.reload()}>
              Try again
            </Button>
          }
        />
      )}
      {lists.data?.length === 0 && !creating && (
        <EmptyState
          icon={ListPlus}
          title="No lists yet"
          description="Make a list of books to recommend, add books from your library with a note for each, and share it with a link."
        />
      )}
      {lists.data && lists.data.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {lists.data.map((list) => (
            <li key={list.id}>
              <Link
                to={`/lists/${list.id}`}
                className="block rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{list.title}</span>
                  {list.shareSlug && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Share2 className="size-3" aria-hidden />
                      Shared
                    </span>
                  )}
                </span>
                {list.description && (
                  <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{list.description}</span>
                )}
                <span className="mt-2 block text-xs text-muted-foreground">Updated {timeAgo(list.updatedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ListsPage() {
  return (
    <>
      <PageHeader title="Recommendation lists" description="Curate books for someone and share the list with a link." />
      <RequireOnline what="Recommendation lists" needsProfile>
        {() => <Lists />}
      </RequireOnline>
    </>
  );
}
