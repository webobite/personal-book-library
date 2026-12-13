import { CloudOff, LogIn, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, LoadingState } from '@/components/common/states';
import { BookCover } from '@/components/book/book-cover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { MemberStatus } from '@/online/community';
import { useSession, type Profile } from '@/online/session-store';
import type { BookSnapshot } from '@/online/snapshot';

const STATUS_LABEL: Record<MemberStatus, string> = {
  online: 'Online',
  offline: 'Offline',
  disabled: 'Disabled',
};

export function StatusDot({ status, withLabel = false }: { status: MemberStatus; withLabel?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={cn(
          'inline-block size-2 rounded-full',
          status === 'online' && 'bg-emerald-500',
          status === 'offline' && 'bg-muted-foreground/40',
          status === 'disabled' && 'bg-destructive',
        )}
        aria-hidden
      />
      {withLabel ? STATUS_LABEL[status] : <span className="sr-only">{STATUS_LABEL[status]}</span>}
    </span>
  );
}

/** A shared book: cover, title and authors. Covers come only from https links. */
export function SnapshotRow({ book, children, className }: { book: BookSnapshot; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex gap-3', className)}>
      <BookCover
        book={{
          title: book.title,
          authors: book.authors,
          cover: book.coverUrl ? { kind: 'url', url: book.coverUrl } : undefined,
        }}
        sizes="thumb"
        className="shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{book.title}</p>
        <p className="text-sm text-muted-foreground">{book.authors.join(', ')}</p>
        {children}
      </div>
    </div>
  );
}

/** Opens the Add book form filled in with this book. */
export function AddToLibraryButton({ book, size = 'sm' }: { book: BookSnapshot; size?: 'sm' | 'default' }) {
  return (
    <Button asChild variant="outline" size={size}>
      <Link to="/books/new" state={{ prefill: book }}>
        Add to my library
      </Link>
    </Button>
  );
}

/**
 * Shows its children only when online mode is set up and the person is signed in
 * (and, with `needsProfile`, has picked a display name). Otherwise explains what's missing.
 */
export function RequireOnline({
  children,
  needsProfile = false,
  what,
}: {
  children: (ctx: { userId: string; profile: Profile | null }) => ReactNode;
  needsProfile?: boolean;
  what: string;
}) {
  const phase = useSession((s) => s.phase);
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.profile);

  if (phase === 'off') {
    return (
      <EmptyState
        icon={CloudOff}
        title="Online mode isn't set up on this site"
        description={`${what} need an online account, and this copy of Bookshelf runs in local-only mode. Your library still works here.`}
      />
    );
  }
  if (phase === 'loading' || (phase === 'signed-in' && needsProfile && profile === undefined)) return <LoadingState rows={3} />;
  if (phase !== 'signed-in' || !user) {
    return (
      <EmptyState
        icon={LogIn}
        title="Sign in to continue"
        description={`${what} need you to be signed in.`}
        action={
          <Button asChild>
            <Link to="/account">Sign in</Link>
          </Button>
        }
      />
    );
  }
  if (needsProfile && !profile) {
    return (
      <EmptyState
        icon={UserRound}
        title="Choose a display name first"
        description="Other readers see your display name, never your email."
        action={
          <Button asChild>
            <Link to="/account">Choose a name</Link>
          </Button>
        }
      />
    );
  }
  if (needsProfile && profile?.disabled) {
    return (
      <EmptyState
        icon={UserRound}
        title="Your account is disabled"
        description="An admin has turned off community features for this account. Your own library still works and syncs."
      />
    );
  }
  return <>{children({ userId: user.id, profile: profile ?? null })}</>;
}

export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return new Date(iso).toLocaleDateString();
}
