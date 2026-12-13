import type { LucideIcon } from 'lucide-react';
import { BookMarked, BookOpen, CheckCircle2, House, Library, MapPinned, NotebookPen, Settings } from 'lucide-react';
import type { ReadingStatus } from '@/domain/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Show a live count of books with this status (or all books) beside the link. */
  count?: ReadingStatus | 'all';
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Library',
    items: [
      { to: '/', label: 'Dashboard', icon: House },
      { to: '/books', label: 'My Books', icon: Library, count: 'all' },
    ],
  },
  {
    label: 'Shelves',
    items: [
      { to: '/reading', label: 'Currently Reading', icon: BookOpen, count: 'reading' },
      { to: '/want-to-read', label: 'Want to Read', icon: BookMarked, count: 'want_to_read' },
      { to: '/completed', label: 'Completed', icon: CheckCircle2, count: 'completed' },
    ],
  },
  {
    label: 'Desk',
    items: [
      { to: '/notes', label: 'Notes', icon: NotebookPen },
      { to: '/libraries', label: 'Bengaluru Libraries', icon: MapPinned },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** The destinations on the phone's bottom bar, within thumb reach. */
export const TAB_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/books', label: 'Books', icon: Library },
  { to: '/reading', label: 'Reading', icon: BookOpen },
  { to: '/notes', label: 'Notes', icon: NotebookPen },
];
