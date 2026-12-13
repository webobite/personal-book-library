import { Search, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MessageButton } from '@/features/online/message-button';
import { RequireOnline, StatusDot, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { loadMembers, setMemberDisabled, type Member } from '@/online/community';
import { onlineErrorMessage } from '@/online/errors';
import type { Profile } from '@/online/session-store';

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

function MemberRow({ member, isAdmin, onChanged }: { member: Member; isAdmin: boolean; onChanged: () => void }) {
  const disabled = member.status === 'disabled';
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium">
          <span className="truncate">{member.displayName}</span>
          {member.isMe && <span className="text-xs text-muted-foreground">(you)</span>}
          {member.isAdmin && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <ShieldCheck className="size-3" aria-hidden />
              Admin
            </span>
          )}
        </p>
        <p className="flex items-center gap-2">
          <StatusDot status={member.status} withLabel />
          {isAdmin && member.lastSeenAt && member.status !== 'online' && (
            <span className="text-xs text-muted-foreground">last seen {timeAgo(member.lastSeenAt)}</span>
          )}
        </p>
      </div>
      <div className="flex gap-1">
        {!member.isMe && !disabled && <MessageButton userId={member.id} name={member.displayName} />}
        {isAdmin && !member.isMe && !member.isAdmin && (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="ghost" className={disabled ? undefined : 'text-destructive hover:text-destructive'}>
                {disabled ? 'Enable' : 'Disable'}
              </Button>
            }
            title={disabled ? `Enable ${member.displayName}?` : `Disable ${member.displayName}?`}
            description={
              disabled
                ? 'They can post recommendations and send messages again.'
                : "They can still use and sync their own library, but can't post recommendations, send messages or appear as active. Their shared lists stop opening."
            }
            confirmLabel={disabled ? 'Enable' : 'Disable'}
            destructive={!disabled}
            onConfirm={async () => {
              try {
                await setMemberDisabled(member.id, !disabled);
                onChanged();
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

function Members({ profile }: { profile: Profile | null }) {
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 300);
  const members = useRemote(() => loadMembers(q), [q], 60_000);
  const isAdmin = profile?.role === 'admin';
  const list = members.data ?? [];
  const counts = { online: 0, offline: 0, disabled: 0 };
  for (const m of list) counts[m.status] += 1;

  return (
    <div className="grid max-w-3xl gap-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          className="pl-9"
          aria-label="Search members"
          placeholder="Search by display name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {members.data && (
        <p className="text-sm text-muted-foreground" role="status">
          {counts.online} online · {counts.offline} offline
          {counts.disabled ? ` · ${counts.disabled} disabled` : ''}
        </p>
      )}
      {members.loading && <LoadingState rows={4} />}
      {members.error && (
        <ErrorState
          title="Couldn't load members"
          description={members.error}
          action={
            <Button variant="outline" onClick={() => void members.reload()}>
              Try again
            </Button>
          }
        />
      )}
      {members.data && list.length === 0 && <EmptyState icon={Users} title={q ? 'No one matches' : 'No members yet'} />}
      {list.length > 0 && (
        <ul className="grid gap-2">
          {list.map((m) => (
            <MemberRow key={m.id} member={m} isAdmin={isAdmin} onChanged={() => void members.reload()} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Only display names and online status are shown. Readers who chose not to be listed don't appear here.
      </p>
    </div>
  );
}

export function MembersPage() {
  return (
    <>
      <PageHeader title="Members" description="Who's online, and who you can message." />
      <RequireOnline what="Members" needsProfile>
        {({ profile }) => <Members profile={profile} />}
      </RequireOnline>
    </>
  );
}
