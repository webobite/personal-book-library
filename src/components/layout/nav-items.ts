import type { LucideIcon } from 'lucide-react';
import { BookMarked, BookOpen, CheckCircle2, LayoutDashboard, Library, MapPinned, NotebookPen, Settings } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/books', label: 'My Books', icon: Library },
  { to: '/reading', label: 'Currently Reading', icon: BookOpen },
  { to: '/want-to-read', label: 'Want to Read', icon: BookMarked },
  { to: '/completed', label: 'Completed', icon: CheckCircle2 },
  { to: '/notes', label: 'Notes', icon: NotebookPen },
  { to: '/libraries', label: 'Bengaluru Libraries', icon: MapPinned },
  { to: '/settings', label: 'Settings', icon: Settings },
];
