import { Menu, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { ReadingStatus } from '@/domain/types';
import { OnlineNav } from '@/features/online/online-nav';
import { useAllBooks } from '@/hooks/use-books';
import { cn } from '@/lib/utils';
import { NAV_GROUPS, TAB_ITEMS, type NavItem } from './nav-items';

/** The wordmark: a laterite bookmark ribbon beside the name, set in the serif. */
function Brand() {
  return (
    <Link to="/" className="group flex items-center gap-2.5 rounded-md px-2 py-1">
      <svg viewBox="0 0 16 22" className="h-5 w-auto text-brand transition-transform duration-300 group-hover:translate-y-0.5" aria-hidden>
        <path d="M2 0h12v22l-6-5-6 5z" fill="currentColor" />
      </svg>
      <span className="font-serif text-xl leading-none font-medium tracking-tight">Bookshelf</span>
    </Link>
  );
}

function useShelfCounts(): Record<ReadingStatus | 'all', number> | undefined {
  const books = useAllBooks();
  return useMemo(() => {
    if (!books) return undefined;
    const counts = { all: books.length, want_to_read: 0, reading: 0, completed: 0, on_hold: 0, dropped: 0 };
    for (const b of books) counts[b.status] += 1;
    return counts;
  }, [books]);
}

function NavRow({ item, count, onNavigate }: { item: NavItem; count?: number; onNavigate?: () => void }) {
  const { to, label, icon: Icon } = item;
  return (
    <NavLink
      to={to}
      end={to === '/'}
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
          <span className="flex-1 truncate">{label}</span>
          {count !== undefined && count > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums" aria-hidden>
              {count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const counts = useShelfCounts();
  return (
    <nav aria-label="Main" className="grid gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="grid gap-0.5">
          <p className="eyebrow mb-1.5 px-3" aria-hidden>
            {group.label}
          </p>
          {group.items.map((item) => (
            <NavRow key={item.to} item={item} count={item.count && counts ? counts[item.count] : undefined} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Bottom bar on phones: the four places people go most, plus Add, under the thumb. */
function TabBar() {
  return (
    <nav
      aria-label="Shortcuts"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-stretch">
        {TAB_ITEMS.slice(0, 2).map((item) => (
          <TabLink key={item.to} item={item} />
        ))}
        <li className="grid place-items-center">
          <Link
            to="/books/new"
            aria-label="Add a book"
            className="grid size-11 place-items-center rounded-full bg-brand text-brand-foreground shadow-[var(--shadow-book)] transition-transform duration-150 active:scale-95"
          >
            <Plus className="size-5" aria-hidden />
          </Link>
        </li>
        {TAB_ITEMS.slice(2).map((item) => (
          <TabLink key={item.to} item={item} />
        ))}
      </ul>
    </nav>
  );
}

function TabLink({ item }: { item: NavItem }) {
  const { to, label, icon: Icon } = item;
  return (
    <li>
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          cn(
            'flex h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted-foreground transition-colors',
            isActive && 'text-foreground',
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon className={cn('size-5 transition-transform duration-200', isActive && 'text-brand -translate-y-px')} aria-hidden />
            {label}
          </>
        )}
      </NavLink>
    </li>
  );
}

/**
 * The bottom bar shows on top-level screens only. Book pages, forms and single
 * library pages and conversations are focused tasks with their own Back and Save actions, so the
 * bar steps aside there and gives the content the full height.
 */
function showsTabBar(pathname: string): boolean {
  return !/^\/(books\/|libraries\/|messages\/)/.test(pathname);
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const tabBar = showsTabBar(location.pathname);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 overflow-y-auto border-r bg-sidebar px-3 py-6 md:flex">
        <Brand />
        <NavList />
        <OnlineNav />
        <Button asChild variant="brand" className="mt-auto">
          <Link to="/books/new">
            <Plus aria-hidden />
            Add book
          </Link>
        </Button>
      </aside>

      <header className="sticky top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b bg-background/92 px-2 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="gap-7 overflow-y-auto px-3 py-6">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
            <Brand />
            <NavList onNavigate={() => setMenuOpen(false)} />
            <OnlineNav onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <Brand />
        <Button asChild variant="ghost" size="icon" aria-label="Add book">
          <Link to="/books/new">
            <Plus />
          </Link>
        </Button>
      </header>

      <main
        id="main"
        tabIndex={-1}
        data-tab-bar={tabBar || undefined}
        className={cn(
          'mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] outline-none sm:px-6 md:pb-10 lg:px-10 lg:pt-10',
          tabBar && 'max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]',
        )}
      >
        {/* Keyed on the path so each screen arrives with a short settle, not a hard cut. */}
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      {tabBar && <TabBar />}
    </div>
  );
}
