import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from '@/domain/duration';
import { checkProgressValue, displayPercent, progressLabel, progressPercent } from '@/domain/progress';
import { reachedEnd, statusChangePatch } from '@/domain/status';
import { makeBook } from './helpers';

describe('progressPercent', () => {
  it('uses pages for physical books', () => {
    expect(progressPercent(makeBook({ format: 'physical', totalPages: 200, currentPage: 50 }))).toBe(25);
  });

  it('uses pages for eBooks', () => {
    expect(progressPercent(makeBook({ format: 'ebook', totalPages: 400, currentPage: 100 }))).toBe(25);
  });

  it('uses seconds for audiobooks', () => {
    const book = makeBook({ format: 'audiobook', totalPages: undefined, totalDurationSec: 3600, currentPositionSec: 900 });
    expect(progressPercent(book)).toBe(25);
  });

  it('never goes below 0 or above 100', () => {
    expect(progressPercent(makeBook({ totalPages: 100, currentPage: 150 }))).toBe(100);
    expect(progressPercent(makeBook({ totalPages: 100, currentPage: -5 }))).toBe(0);
  });

  it('is 0 when there is no total', () => {
    expect(progressPercent(makeBook({ totalPages: undefined, currentPage: 10 }))).toBe(0);
  });

  it('only shows 100% when actually finished', () => {
    expect(displayPercent(makeBook({ totalPages: 1000, currentPage: 999 }))).toBe(99);
    expect(displayPercent(makeBook({ totalPages: 1000, currentPage: 1000 }))).toBe(100);
  });

  it('labels pages and durations', () => {
    expect(progressLabel(makeBook({ totalPages: 336, currentPage: 120 }))).toBe('120 of 336 pages');
    expect(
      progressLabel(makeBook({ format: 'audiobook', totalDurationSec: 34200, currentPositionSec: 15000 })),
    ).toBe('4h 10m of 9h 30m');
  });
});

describe('checkProgressValue', () => {
  const book = makeBook({ totalPages: 300 });
  it('accepts values from 0 to the total', () => {
    expect(checkProgressValue(book, 0)).toEqual({ ok: true, value: 0 });
    expect(checkProgressValue(book, 300)).toEqual({ ok: true, value: 300 });
  });
  it('rejects values outside the range', () => {
    expect(checkProgressValue(book, -1)).toMatchObject({ ok: false });
    expect(checkProgressValue(book, 301)).toMatchObject({ ok: false });
    expect(checkProgressValue(book, Number.NaN)).toMatchObject({ ok: false });
  });
});

describe('statusChangePatch', () => {
  const today = '2026-12-13';

  it('sets the start date when reading begins', () => {
    expect(statusChangePatch(makeBook(), 'reading', today)).toMatchObject({ status: 'reading', startedOn: today });
  });

  it('keeps an existing start date', () => {
    const patch = statusChangePatch(makeBook({ startedOn: '2026-01-01' }), 'reading', today);
    expect(patch.startedOn).toBeUndefined();
  });

  it('completing a page book moves progress to the last page and sets dates', () => {
    const patch = statusChangePatch(makeBook({ totalPages: 250, currentPage: 40, status: 'reading', startedOn: '2026-12-01' }), 'completed', today);
    expect(patch).toMatchObject({ status: 'completed', currentPage: 250, completedOn: today });
    expect(patch.startedOn).toBeUndefined();
  });

  it('completing an audiobook moves the position to the end', () => {
    const book = makeBook({ format: 'audiobook', totalPages: undefined, totalDurationSec: 5000 });
    expect(statusChangePatch(book, 'completed', today)).toMatchObject({ currentPositionSec: 5000 });
  });

  it('leaving Completed clears the finish date but keeps progress', () => {
    const book = makeBook({ status: 'completed', currentPage: 300, completedOn: '2026-12-10' });
    const patch = statusChangePatch(book, 'on_hold', today);
    expect('completedOn' in patch && patch.completedOn === undefined).toBe(true);
    expect(patch.currentPage).toBeUndefined();
  });

  it('allows any status to move to any other', () => {
    const statuses = ['want_to_read', 'reading', 'completed', 'on_hold', 'dropped'] as const;
    for (const from of statuses) {
      for (const to of statuses) {
        expect(statusChangePatch(makeBook({ status: from }), to, today).status).toBe(to);
      }
    }
  });

  it('detects reaching the end', () => {
    expect(reachedEnd(makeBook({ status: 'reading', totalPages: 10, currentPage: 10 }))).toBe(true);
    expect(reachedEnd(makeBook({ status: 'completed', totalPages: 10, currentPage: 10 }))).toBe(false);
  });
});

describe('durations', () => {
  it('parses h:mm:ss, h:mm and minutes', () => {
    expect(parseDuration('9:30:00')).toBe(34200);
    expect(parseDuration('1:05')).toBe(3900);
    expect(parseDuration('45')).toBe(2700);
    expect(parseDuration('1:75')).toBeUndefined();
    expect(parseDuration('abc')).toBeUndefined();
  });
  it('formats', () => {
    expect(formatDuration(3900)).toBe('1h 05m');
    expect(formatDuration(600)).toBe('10m');
    expect(formatDuration(0)).toBe('0m');
  });
});
