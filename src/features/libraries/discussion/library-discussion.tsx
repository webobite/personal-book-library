import { MessagesSquare, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  MAX_COMMENT_LENGTH,
  useDiscussionBackend,
  validateComment,
  type DiscussionBackend,
  type DiscussionUser,
  type LibraryComment,
} from './backend';

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function Thread({ backend, libraryId }: { backend: DiscussionBackend; libraryId: string }) {
  const [user, setUser] = useState<DiscussionUser | null>(null);
  const [comments, setComments] = useState<LibraryComment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);

  const load = useCallback(() => {
    backend.list(libraryId).then(
      (list) => {
        setComments(list);
        setLoadError(null);
      },
      (err: unknown) => setLoadError(err instanceof Error ? err.message : "Couldn't load the discussion."),
    );
  }, [backend, libraryId]);

  useEffect(() => {
    let alive = true;
    void backend.getUser().then((u) => alive && setUser(u));
    const stop = backend.onUserChange((u) => setUser(u));
    return () => {
      alive = false;
      stop();
    };
  }, [backend]);

  useEffect(() => {
    load();
    return backend.watch(libraryId, load);
  }, [backend, libraryId, load]);

  async function post() {
    if (!user) return;
    const problem = validateComment(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPosting(true);
    try {
      const added = await backend.post(libraryId, user, draft);
      setComments((prev) => [added, ...(prev ?? []).filter((c) => c.id !== added.id)]);
      setDraft('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't post your comment.");
    } finally {
      setPosting(false);
    }
  }

  async function remove(id: string) {
    try {
      await backend.remove(id);
      setComments((prev) => (prev ?? []).filter((c) => c.id !== id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete the comment.");
    }
  }

  return (
    <>
      {user ? (
        <form
          className="mb-4 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void post();
          }}
        >
          <Label htmlFor="library-comment">Add to the discussion as {user.displayName}</Label>
          <Textarea
            id="library-comment"
            value={draft}
            maxLength={MAX_COMMENT_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Share a tip about this library, a book you found here, or a question for other readers"
            rows={3}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Everyone can read this. Please don't share phone numbers or addresses.
            </span>
            <Button type="submit" size="sm" disabled={posting}>
              {posting ? 'Posting…' : 'Post'}
            </Button>
          </div>
        </form>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">
          <a href={backend.signInHref} className="font-medium text-foreground underline underline-offset-2">
            Sign in
          </a>{' '}
          to join the discussion. Anyone can read it.
        </p>
      )}

      {loadError ? (
        <p className="text-sm text-destructive">{loadError}</p>
      ) : comments === null ? (
        <p className="text-sm text-muted-foreground">Loading the discussion…</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet. Start the conversation.</p>
      ) : (
        <ol className="grid gap-3" aria-label="Comments">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg border p-3">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  <span className="font-medium text-foreground">{c.displayName}</span> · {when(c.createdAt)}
                </span>
                {user?.id === c.userId && (
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => void remove(c.id)} aria-label="Delete my comment">
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap break-words">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Discussion for one library. Shows a note instead while online accounts aren't switched on. */
export function LibraryDiscussion({ libraryId }: { libraryId: string }) {
  const backend = useDiscussionBackend();
  return (
    <section aria-labelledby="discussion" className="rounded-lg border bg-card shadow-[var(--shadow-paper)] p-5">
      <h2 id="discussion" className="mb-3 flex items-center gap-2 font-semibold">
        <MessagesSquare className="size-4" aria-hidden /> Discussion
      </h2>
      {backend ? (
        <Thread backend={backend} libraryId={libraryId} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Discussion opens once online accounts are switched on for this site. Your private notes below still work.
        </p>
      )}
    </section>
  );
}
