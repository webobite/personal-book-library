import { MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { RequireOnline, StatusDot, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { cn } from '@/lib/utils';
import { listConversations } from '@/online/chat';

function Conversations() {
  const convos = useRemote(listConversations, [], 15_000);
  if (convos.loading) return <LoadingState rows={4} />;
  if (convos.error)
    return (
      <ErrorState
        title="Couldn't load your messages"
        description={convos.error}
        action={
          <Button variant="outline" onClick={() => void convos.reload()}>
            Try again
          </Button>
        }
      />
    );
  const list = convos.data ?? [];
  if (list.length === 0)
    return (
      <EmptyState
        icon={MessageCircle}
        title="No messages yet"
        description="Message a reader from the members list or from one of their recommendations."
        action={
          <Button asChild variant="outline">
            <Link to="/members">See members</Link>
          </Button>
        }
      />
    );
  return (
    <ul className="grid max-w-3xl gap-2">
      {list.map((c) => (
        <li key={c.id}>
          <Link
            to={`/messages/${c.id}`}
            className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className={cn('truncate', c.unread > 0 ? 'font-semibold' : 'font-medium')}>{c.otherName}</span>
                <StatusDot status={c.otherStatus} />
                {c.blocked && <span className="text-xs text-muted-foreground">Blocked</span>}
              </span>
              <span className="block truncate text-sm text-muted-foreground">{c.lastMessage ?? 'No messages yet'}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-xs text-muted-foreground">{timeAgo(c.lastMessageAt)}</span>
              {c.unread > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                  {c.unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MessagesPage() {
  return (
    <>
      <PageHeader title="Messages" description="Private conversations with other readers." />
      <RequireOnline what="Messages" needsProfile>
        {() => <Conversations />}
      </RequireOnline>
    </>
  );
}
