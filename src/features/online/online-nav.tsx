import { ListChecks, MessageCircle, UserRound, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { isOnlineConfigured } from '@/online/config';
import { useSession } from '@/online/session-store';

const ITEMS = [
  { to: '/lists', label: 'Lists', icon: ListChecks },
  { to: '/community', label: 'Community', icon: Users },
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/account', label: 'Account', icon: UserRound },
] as const;

/** The online part of the menu, styled like the main groups. Hidden on sites that run in local-only mode. */
export function OnlineNav({ onNavigate }: { onNavigate?: () => void }) {
  const unread = useSession((s) => s.unread);
  const phase = useSession((s) => s.phase);
  if (!isOnlineConfigured) return null;
  return (
    <nav aria-label="Online" className="grid gap-0.5">
      <p className="eyebrow mb-1.5 px-3" aria-hidden>
        Online
      </p>
      {ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group/nav relative flex items-center gap-3 rounded-md py-2 pr-2.5 pl-3 text-sm text-muted-foreground transition-colors duration-150 hover:bg-accent/70 hover:text-foreground',
              isActive && 'bg-card font-medium text-foreground shadow-[var(--shadow-paper)] hover:bg-card',
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  'absolute top-1.5 bottom-1.5 left-0 w-[3px] origin-center rounded-full bg-brand transition-transform duration-300 ease-[var(--ease-out)]',
                  isActive ? 'scale-y-100' : 'scale-y-0',
                )}
                aria-hidden
              />
              <Icon className={cn('size-4 shrink-0', isActive && 'text-brand')} aria-hidden />
              <span className="flex-1 truncate">{to === '/account' && phase === 'signed-out' ? 'Sign in' : label}</span>
              {to === '/messages' && unread > 0 && (
                <span className="rounded-full bg-brand px-1.5 text-xs font-medium text-brand-foreground tabular-nums">
                  {unread > 99 ? '99+' : unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
