import { BookHeart, Trash2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Field, fieldAria } from '@/components/common/field';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { BookPicker } from '@/features/online/book-picker';
import { MessageButton } from '@/features/online/message-button';
import { AddToLibraryButton, RequireOnline, SnapshotRow, StatusDot, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import {
  deletePost,
  FEED_PAGE,
  loadFeed,
  loadStats,
  postRecommendation,
  validateRecommendation,
  type CommunityPost,
} from '@/online/community';
import { onlineErrorMessage } from '@/online/errors';
import type { Profile } from '@/online/session-store';
import { snapshotOf, type BookSnapshot } from '@/online/snapshot';

function Stats() {
  const stats = useRemote(loadStats, [], 60_000);
  if (!stats.data) return null;
  const s = stats.data;
  return (
    <section aria-label="Members" className="grid grid-cols-3 gap-2 sm:max-w-md">
      {(
        [
          ['online', s.online, 'Online'],
          ['offline', s.offline, 'Offline'],
          ['disabled', s.disabled, 'Disabled'],
        ] as const
      ).map(([status, count, label]) => (
        <Link key={status} to="/members" className="rounded-xl border bg-card p-3 hover:bg-accent">
          <span className="block text-2xl font-semibold tabular-nums">{count}</span>
          <StatusDot status={status} withLabel />
          <span className="sr-only"> {label} members</span>
        </Link>
      ))}
    </section>
  );
}

function RecommendForm({ onPosted }: { onPosted: () => void }) {
  const [book, setBook] = useState<BookSnapshot | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!book) return setError('Pick a book from your library first.');
    const problem = validateRecommendation(note);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await postRecommendation(book, note);
      setBook(null);
      setNote('');
      setError(undefined);
      toast.success('Recommendation shared');
      onPosted();
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recommend a book to everyone</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3" onSubmit={submit} noValidate>
          {book ? (
            <SnapshotRow book={book}>
              <Button type="button" size="sm" variant="ghost" className="mt-1 px-0" onClick={() => setBook(null)}>
                Pick another book
              </Button>
            </SnapshotRow>
          ) : (
            <BookPicker
              title="Pick a book to recommend"
              trigger={
                <Button type="button" variant="outline" className="justify-self-start">
                  <BookHeart aria-hidden />
                  Pick a book from your library
                </Button>
              }
              onPick={([picked]) => {
                if (picked) setBook(snapshotOf(picked));
              }}
            />
          )}
          <Field id="rec-note" label="Why you recommend it" error={error}>
            <Textarea
              {...fieldAria('rec-note', error)}
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy} className="justify-self-start">
            {busy ? 'Sharing…' : 'Share with the community'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PostCard({ post, canDelete, onDeleted }: { post: CommunityPost; canDelete: boolean; onDeleted: () => void }) {
  return (
    <li className="rounded-xl border bg-card p-4">
      <p className="mb-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{post.authorName}</span> recommended · {timeAgo(post.createdAt)}
      </p>
      <SnapshotRow book={post}>
        <p className="mt-2 whitespace-pre-wrap text-sm">{post.note}</p>
      </SnapshotRow>
      <div className="mt-3 flex flex-wrap justify-end gap-1">
        <AddToLibraryButton book={post} />
        {!post.isMine && <MessageButton userId={post.authorId} name={post.authorName} label="Message" />}
        {canDelete && (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="ghost" aria-label={`Remove recommendation of ${post.title}`}>
                <Trash2 aria-hidden />
                Remove
              </Button>
            }
            title="Remove this recommendation?"
            description="It disappears from the community feed for everyone."
            confirmLabel="Remove"
            destructive
            onConfirm={async () => {
              try {
                await deletePost(post.id);
                onDeleted();
              } catch (err) {
                toast.error(onlineErrorMessage(err));
              }
            }}
          />
        )}
      </div>
    </li>
  );
}

function Feed({ profile }: { profile: Profile | null }) {
  const first = useRemote(() => loadFeed(), [], 60_000);
  const [older, setOlder] = useState<CommunityPost[]>([]);
  const [more, setMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);

  const seen = new Set<string>();
  const posts = [...(first.data ?? []), ...older].filter((p) => !removed.includes(p.id) && !seen.has(p.id) && seen.add(p.id));

  async function loadOlder() {
    const last = posts.at(-1);
    if (!last) return;
    setLoadingMore(true);
    try {
      const page = await loadFeed(last.createdAt);
      setOlder((o) => [...o, ...page]);
      setMore(page.length === FEED_PAGE);
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="grid gap-4">
      <RecommendForm onPosted={() => void first.reload()} />
      <h2 className="text-lg font-semibold">Latest recommendations</h2>
      {first.loading && <LoadingState rows={3} />}
      {first.error && (
        <ErrorState
          title="Couldn't load the feed"
          description={first.error}
          action={
            <Button variant="outline" onClick={() => void first.reload()}>
              Try again
            </Button>
          }
        />
      )}
      {first.data && posts.length === 0 && (
        <EmptyState
          icon={BookHeart}
          title="No recommendations yet"
          description="Be the first: pick a book you loved and say why."
        />
      )}
      {posts.length > 0 && (
        <ul className="grid gap-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              canDelete={post.isMine || profile?.role === 'admin'}
              onDeleted={() => setRemoved((r) => [...r, post.id])}
            />
          ))}
        </ul>
      )}
      {first.data && first.data.length === FEED_PAGE && more && (
        <Button variant="outline" className="justify-self-center" disabled={loadingMore} onClick={() => void loadOlder()}>
          {loadingMore ? 'Loading…' : 'Show older'}
        </Button>
      )}
    </div>
  );
}

export function CommunityPage() {
  return (
    <>
      <PageHeader
        title="Community"
        description="Books other readers recommend, and who's around."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/members">
              <Users aria-hidden />
              Members
            </Link>
          </Button>
        }
      />
      <RequireOnline what="Community recommendations" needsProfile>
        {({ profile }) => (
          <div className="grid max-w-3xl gap-6">
            <Stats />
            <Feed profile={profile} />
          </div>
        )}
      </RequireOnline>
    </>
  );
}
