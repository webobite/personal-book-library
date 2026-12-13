import { compareBooks, countByStatus, type StatusCounts } from './library-query';
import type { Book } from './types';

export interface DashboardData {
  counts: StatusCounts;
  favourites: number;
  completedThisYear: number;
  currentlyReading: Book[];
  recentlyAdded: Book[];
  recentlyUpdated: Book[];
}

/** Everything the dashboard shows, worked out from the full book list. */
export function buildDashboard(books: readonly Book[], today: string, limit = 5): DashboardData {
  const year = today.slice(0, 4);
  const reading = books
    .filter((b) => b.status === 'reading')
    .sort((a, b) => ((a.lastProgressAt ?? a.updatedAt) < (b.lastProgressAt ?? b.updatedAt) ? 1 : -1));
  return {
    counts: countByStatus(books),
    favourites: books.filter((b) => b.favourite).length,
    completedThisYear: books.filter((b) => b.status === 'completed' && b.completedOn?.startsWith(year)).length,
    currentlyReading: reading.slice(0, 4),
    recentlyAdded: [...books].sort(compareBooks('recently_added')).slice(0, limit),
    recentlyUpdated: [...books].sort(compareBooks('recently_updated')).slice(0, limit),
  };
}
