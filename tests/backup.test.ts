import { describe, expect, it } from 'vitest';
import { BACKUP_APP, parseBackup, planMerge, summariseBackup, type BackupFile } from '@/domain/backup';
import { makeBook } from './helpers';

function file(overrides: Partial<BackupFile['data']> = {}, top: Record<string, unknown> = {}): string {
  const book = makeBook({ id: 'b1', title: 'Make It Stick', isbn: '9780674729018', cover: { kind: 'upload', coverId: 'c1' } });
  return JSON.stringify({
    app: BACKUP_APP,
    formatVersion: 1,
    exportedAt: '2026-12-13T12:00:00.000Z',
    data: {
      books: [book, makeBook({ id: 'b2', title: 'Sapiens' })],
      notes: [
        { id: 'n1', bookId: 'b1', kind: 'quote', text: 'Effort helps.', page: 4, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' },
        { id: 'n2', bookId: 'b2', kind: 'note', text: 'Cooperation.', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' },
      ],
      activity: [{ id: 'a1', bookId: 'b1', at: '2026-12-01T00:00:00Z', kind: 'status', from: 'want_to_read', to: 'reading' }],
      covers: [{ id: 'c1', bookId: 'b1', mimeType: 'image/png', data: 'iVBORw0KGgo=', createdAt: '2026-12-01T00:00:00Z' }],
      settings: { theme: 'dark', defaultView: 'list' },
      ...overrides,
    },
    ...top,
  });
}

describe('parsing a backup', () => {
  it('accepts a valid file and summarises it', () => {
    const result = parseBackup(file());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(summariseBackup(result.backup)).toEqual({
      exportedAt: '2026-12-13T12:00:00.000Z',
      books: 2,
      notes: 1,
      quotes: 1,
      activity: 1,
      covers: 1,
    });
  });

  it('strips unknown fields', () => {
    const result = parseBackup(file({ books: [{ ...makeBook({ id: 'x' }), evil: '<script>' } as never] , notes: [], activity: [], covers: [] }));
    expect(result.ok && 'evil' in result.backup.data.books[0]!).toBe(false);
  });

  it('refuses files that are not backups, or are broken', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: expect.stringContaining('not valid JSON') });
    expect(parseBackup('{"app":"other"}')).toEqual({ ok: false, error: 'This is not a Personal Book Library backup.' });
    expect(parseBackup(file({}, { formatVersion: 2 }))).toEqual({ ok: false, error: expect.stringContaining('newer version') });
    expect(parseBackup(file({ covers: [] }))).toEqual({ ok: false, error: expect.stringContaining('cover image that is missing') });
    expect(parseBackup(file({ activity: [{ id: 'a', bookId: 'zzz', at: '2026-12-01T00:00:00Z', kind: 'status', from: 'reading', to: 'completed' }] }))).toEqual({
      ok: false,
      error: expect.stringContaining('not in the file'),
    });
    const bad = makeBook({ id: 'b9', totalPages: 10, currentPage: 50 });
    expect(parseBackup(file({ books: [bad], notes: [], activity: [], covers: [] }))).toEqual({ ok: false, error: expect.stringContaining('past the last page') });
    const dupes = [makeBook({ id: 'd', isbn: '9780306406157' }), makeBook({ id: 'e', isbn: '9780306406157' })];
    expect(parseBackup(file({ books: dupes, notes: [], activity: [], covers: [] }))).toEqual({ ok: false, error: expect.stringContaining('share the ISBN') });
  });
});

describe('planning a merge', () => {
  it('skips books already here by id or ISBN, with their notes, history and covers', () => {
    const parsed = parseBackup(file());
    if (!parsed.ok) throw new Error(parsed.error);
    const plan = planMerge([{ id: 'other', isbn: '9780674729018' }], parsed.backup);
    expect(plan.add.map((b) => b.id)).toEqual(['b2']);
    expect(plan.skipped).toEqual([{ title: 'Make It Stick', reason: 'same-isbn' }]);
    expect(plan.notes.map((n) => n.id)).toEqual(['n2']);
    expect(plan.activity).toEqual([]);
    expect(plan.covers).toEqual([]);

    expect(planMerge([{ id: 'b2' }], parsed.backup).skipped).toEqual([{ title: 'Sapiens', reason: 'same-id' }]);
  });
});
