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

/** The most books a yearly goal can ask for. */
export const MAX_READING_GOAL = 1000;

export interface GoalProgress {
  goal: number;
  done: number;
  /** 0 to 100. */
  percent: number;
  /** Books you would have finished by today at an even pace. */
  expectedByNow: number;
}

/** How far through this year's reading goal you are. Undefined when no goal is set. */
export function readingGoalProgress(done: number, goal: number, today: string): GoalProgress | undefined {
  if (!Number.isInteger(goal) || goal <= 0) return undefined;
  const year = Number(today.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const now = Date.parse(`${today}T00:00:00Z`);
  const dayOfYear = Math.floor((now - start) / 86_400_000) + 1;
  const daysInYear = Math.round((end - start) / 86_400_000);
  return {
    goal,
    done,
    percent: Math.min(100, (done / goal) * 100),
    expectedByNow: Math.floor((goal * dayOfYear) / daysInYear),
  };
}
