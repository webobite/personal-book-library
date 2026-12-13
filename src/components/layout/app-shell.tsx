import { BookHeart, Menu, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { OnlineNav } from '@/features/online/online-nav';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from './nav-items';

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 px-2 font-serif text-lg font-semibold tracking-tight">
      <BookHeart className="size-5 text-primary" aria-hidden />
      Bookshelf
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
              isActive && 'bg-accent font-medium text-foreground',
            )
          }
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function AddBookButton({ className }: { className?: string }) {
  return (
    <Button asChild className={className}>
      <Link to="/books/new">
        <Plus aria-hidden />
        Add book
      </Link>
    </Button>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar px-3 py-5 md:flex">
        <Brand />
        <NavList />
        <OnlineNav />
        <AddBookButton className="mt-auto" />
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-background/90 px-3 backdrop-blur md:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="px-3 py-5">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
            <Brand />
            <NavList onNavigate={() => setMenuOpen(false)} />
            <OnlineNav onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <Brand />
        <Button asChild size="icon" aria-label="Add book">
          <Link to="/books/new">
            <Plus />
          </Link>
        </Button>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
