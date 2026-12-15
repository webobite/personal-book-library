import { describe, expect, it } from 'vitest';
import { buildDashboard, readingGoalProgress } from '@/domain/dashboard';
import { makeBook } from './helpers';

describe('dashboard data', () => {
  const books = [
    makeBook({ id: 'a', status: 'reading', lastProgressAt: '2026-12-01T00:00:00Z', createdAt: '2026-01-01', updatedAt: '2026-12-01' }),
    makeBook({ id: 'b', status: 'reading', lastProgressAt: '2026-12-10T00:00:00Z', createdAt: '2026-02-01', updatedAt: '2026-12-10' }),
    makeBook({ id: 'c', status: 'completed', completedOn: '2026-03-04', favourite: true, createdAt: '2026-03-01', updatedAt: '2026-03-04' }),
    makeBook({ id: 'd', status: 'completed', completedOn: '2025-11-01', createdAt: '2025-10-01', updatedAt: '2025-11-01' }),
    makeBook({ id: 'e', status: 'want_to_read', createdAt: '2026-12-12', updatedAt: '2026-12-12' }),
  ];

  it('counts statuses, favourites and books finished this year', () => {
    const data = buildDashboard(books, '2026-12-13');
    expect(data.counts.total).toBe(5);
    expect(data.counts.reading).toBe(2);
    expect(data.counts.completed).toBe(2);
    expect(data.favourites).toBe(1);
    expect(data.completedThisYear).toBe(1);
  });

  it('lists in-progress books by latest progress, and recent additions and updates', () => {
    const data = buildDashboard(books, '2026-12-13', 3);
    expect(data.currentlyReading.map((b) => b.id)).toEqual(['b', 'a']);
    expect(data.recentlyAdded.map((b) => b.id)).toEqual(['e', 'c', 'b']);
    expect(data.recentlyUpdated.map((b) => b.id)).toEqual(['e', 'b', 'a']);
  });

  it('handles an empty library', () => {
    const data = buildDashboard([], '2026-12-13');
    expect(data.counts.total).toBe(0);
    expect(data.currentlyReading).toEqual([]);
  });
});

describe('yearly reading goal', () => {
  it('is off when no goal is set', () => {
    expect(readingGoalProgress(3, 0, '2026-06-01')).toBeUndefined();
  });

  it('compares books finished with an even pace through the year', () => {
    // 2 July is day 183 of 365, so 24 books a year expects 12 by then.
    expect(readingGoalProgress(10, 24, '2026-07-02')).toEqual({ goal: 24, done: 10, percent: (10 / 24) * 100, expectedByNow: 12 });
  });

  it('caps the bar at 100 once the goal is passed', () => {
    expect(readingGoalProgress(30, 24, '2026-12-31')?.percent).toBe(100);
  });
});
