import { ArrowLeft, Ban, BookPlus, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { BookPicker } from '@/features/online/book-picker';
import { AddToLibraryButton, RequireOnline, SnapshotRow, StatusDot, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { cn } from '@/lib/utils';
import {
  blockMember,
  deleteMessage,
  listConversations,
  loadMessages,
  markRead,
  MESSAGE_MAX,
  sendMessage,
  unblockMember,
  validateMessage,
  type Message,
} from '@/online/chat';
import { onlineErrorMessage } from '@/online/errors';
import { refreshUnread } from '@/online/session';
import { readSnapshot, snapshotOf, type BookSnapshot } from '@/online/snapshot';

const POLL_MS = 5_000;

function useAttachedBook(): BookSnapshot | null {
  const location = useLocation();
  const state = location.state as { attach?: unknown } | null;
  return state?.attach && typeof state.attach === 'object' ? readSnapshot(state.attach as Record<string, unknown>) : null;
}

/** Keeps the messages of one conversation fresh by asking for newer ones every few seconds. */
function useMessages(conversationId: string) {
  const [messages, setMessages] = useState<Message[]>();
  const [error, setError] = useState<string>();
  const latest = useRef<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    // The page remounts this per conversation (see `key` below), so state starts empty.
    latest.current = undefined;

    async function tick(full: boolean) {
      try {
        const page = await loadMessages(conversationId, full ? undefined : latest.current);
        if (!alive) return;
        if (page.length || full) {
          setMessages((prev) => {
            const merged = full ? page : [...(prev ?? []), ...page];
            const seen = new Set<string>();
            return merged.filter((m) => !seen.has(m.id) && seen.add(m.id));
          });
          const last = page.at(-1);
          if (last) latest.current = last.createdAt;
          if (page.length)
            await markRead(conversationId)
              .then(refreshUnread)
              .catch(() => undefined);
        }
        setError(undefined);
      } catch (err) {
        if (alive) setError(onlineErrorMessage(err));
      }
    }

    void tick(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void tick(latest.current === undefined);
    }, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [conversationId]);

  const reloadAll = async () => {
    try {
      const page = await loadMessages(conversationId);
      setMessages(page);
      latest.current = page.at(-1)?.createdAt;
    } catch (err) {
      setError(onlineErrorMessage(err));
    }
  };

  return { messages, error, reloadAll };
}

function Bubble({ message, mine, onDelete }: { message: Message; mine: boolean; onDelete: () => void }) {
  return (
    <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn('group max-w-[85%] rounded-2xl px-3 py-2', mine ? 'bg-primary text-primary-foreground' : 'border bg-card')}
      >
        {message.book && (
          <div className={cn('mb-2 rounded-lg p-2', mine ? 'bg-primary-foreground/10' : 'bg-muted')}>
            <SnapshotRow book={message.book}>
              {!mine && (
                <div className="mt-1">
                  <AddToLibraryButton book={message.book} />
                </div>
              )}
            </SnapshotRow>
          </div>
        )}
        {message.body && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
        <p
          className={cn(
            'mt-1 flex items-center gap-2 text-[11px]',
            mine ? 'text-primary-foreground/70' : 'text-muted-foreground',
          )}
        >
          {timeAgo(message.createdAt)}
          {mine && (
            <button
              type="button"
              className="underline-offset-2 hover:underline"
              onClick={onDelete}
              aria-label="Delete this message"
            >
              <Trash2 className="inline size-3" aria-hidden /> Delete
            </button>
          )}
        </p>
      </div>
    </li>
  );
}

function Composer({
  conversationId,
  initialBook,
  onSent,
}: {
  conversationId: string;
  initialBook: BookSnapshot | null;
  onSent: () => void;
}) {
  const [body, setBody] = useState('');
  const [book, setBook] = useState<BookSnapshot | null>(initialBook);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const problem = validateMessage(body, book);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await sendMessage(conversationId, body, book);
      setBody('');
      setBook(null);
      setError(undefined);
      onSent();
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sticky bottom-0 grid gap-2 border-t bg-background pt-3" onSubmit={submit} noValidate>
      {book && (
        <div className="flex items-start justify-between gap-2 rounded-lg bg-muted p-2">
          <SnapshotRow book={book} />
          <Button type="button" size="icon" variant="ghost" aria-label="Remove the book" onClick={() => setBook(null)}>
            <X aria-hidden />
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <BookPicker
          title="Recommend a book"
          trigger={
            <Button type="button" size="icon" variant="outline" aria-label="Attach a book from your library">
              <BookPlus aria-hidden />
            </Button>
          }
          onPick={([picked]) => {
            if (picked) setBook(snapshotOf(picked));
          }}
        />
        <Textarea
          aria-label="Message"
          rows={2}
          maxLength={MESSAGE_MAX}
          className="min-h-0 flex-1 resize-none"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <Button type="submit" size="icon" disabled={busy} aria-label="Send">
          <Send aria-hidden />
        </Button>
      </div>
    </form>
  );
}

function Conversation({ id, userId }: { id: string; userId: string }) {
  const attached = useAttachedBook();
  const info = useRemote(async () => (await listConversations()).find((c) => c.id === id) ?? null, [id]);
  const { messages, error, reloadAll } = useMessages(id);
  const bottom = useRef<HTMLLIElement>(null);
  const count = messages?.length ?? 0;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  if (info.loading) return <LoadingState rows={4} />;
  if (info.error) return <ErrorState title="Couldn't open this conversation" description={info.error} />;
  const convo = info.data;
  if (!convo)
    return (
      <EmptyState
        icon={X}
        title="Conversation not found"
        action={
          <Button asChild variant="outline">
            <Link to="/messages">Back to messages</Link>
          </Button>
        }
      />
    );

  async function toggleBlock() {
    if (!convo) return;
    try {
      if (convo.blocked) await unblockMember(convo.otherId);
      else await blockMember(convo.otherId);
      await info.reload();
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title={convo.otherName}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to="/messages">
                <ArrowLeft aria-hidden />
                All messages
              </Link>
            </Button>
            {convo.blocked ? (
              <Button variant="outline" size="sm" onClick={() => void toggleBlock()}>
                Unblock
              </Button>
            ) : (
              <ConfirmDialog
                trigger={
                  <Button variant="outline" size="sm">
                    <Ban aria-hidden />
                    Block
                  </Button>
                }
                title={`Block ${convo.otherName}?`}
                description="Neither of you can send messages in this conversation until you unblock them. They aren't told."
                confirmLabel="Block"
                destructive
                onConfirm={() => void toggleBlock()}
              />
            )}
          </>
        }
      />
      <div className="mx-auto grid max-w-3xl gap-3">
        <StatusDot status={convo.otherStatus} withLabel />
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!messages ? (
          <LoadingState rows={3} />
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Say hello, or send a book you think they'd like.</p>
        ) : (
          <ul className="grid gap-2" aria-live="polite">
            {messages.map((m) => (
              <Bubble
                key={m.id}
                message={m}
                mine={m.senderId === userId}
                onDelete={async () => {
                  try {
                    await deleteMessage(m.id);
                    await reloadAll();
                  } catch (err) {
                    toast.error(onlineErrorMessage(err));
                  }
                }}
              />
            ))}
            <li ref={bottom} aria-hidden />
          </ul>
        )}
        {convo.blocked ? (
          <p className="rounded-lg bg-muted p-3 text-sm">You blocked {convo.otherName}. Unblock them to send messages.</p>
        ) : convo.otherStatus === 'disabled' ? (
          <p className="rounded-lg bg-muted p-3 text-sm">This account is disabled, so it can't receive messages.</p>
        ) : (
          <Composer conversationId={id} initialBook={attached} onSent={() => void reloadAll()} />
        )}
      </div>
    </>
  );
}

export function ConversationPage() {
  const { conversationId } = useParams();
  return (
    <RequireOnline what="Messages" needsProfile>
      {({ userId }) => (conversationId ? <Conversation key={conversationId} id={conversationId} userId={userId} /> : null)}
    </RequireOnline>
  );
}
