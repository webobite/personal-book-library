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

/** The online part of the menu. Hidden on sites that run in local-only mode. */
export function OnlineNav({ onNavigate }: { onNavigate?: () => void }) {
  const unread = useSession((s) => s.unread);
  const phase = useSession((s) => s.phase);
  if (!isOnlineConfigured) return null;
  return (
    <nav aria-label="Online" className="mt-4 flex flex-col gap-0.5">
      <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Online</p>
      {ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
              isActive && 'bg-accent font-medium text-foreground',
            )
          }
        >
          <Icon className="size-4" aria-hidden />
          <span className="flex-1">{to === '/account' && phase === 'signed-out' ? 'Sign in' : label}</span>
          {to === '/messages' && unread > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
              {unread > 99 ? '99+' : unread}
              <span className="sr-only"> unread</span>
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
