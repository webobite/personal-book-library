import { useEffect, useState } from 'react';

/** Libraries the visitor marked as visited or favourite. Kept in this browser only. */
export interface LibraryMark {
  favourite?: boolean;
  visitedOn?: string; // YYYY-MM-DD in the visitor's own calendar
}
export type LibraryMarks = Record<string, LibraryMark>;

export const MARKS_KEY = 'library-marks:v1';
const listeners = new Set<() => void>();

export function readMarks(storage: Storage = localStorage): LibraryMarks {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(MARKS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: LibraryMarks = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const m = v as Record<string, unknown>;
      const mark: LibraryMark = {};
      if (m.favourite === true) mark.favourite = true;
      if (typeof m.visitedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.visitedOn)) mark.visitedOn = m.visitedOn;
      if (mark.favourite || mark.visitedOn) out[id] = mark;
    }
    return out;
  } catch {
    return {};
  }
}

function write(marks: LibraryMarks, storage: Storage) {
  storage.setItem(MARKS_KEY, JSON.stringify(marks));
  for (const l of listeners) l();
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function setFavourite(id: string, favourite: boolean, storage: Storage = localStorage): void {
  const marks = readMarks(storage);
  const next: LibraryMark = { ...marks[id] };
  if (favourite) next.favourite = true;
  else delete next.favourite;
  if (next.favourite || next.visitedOn) marks[id] = next;
  else delete marks[id];
  write(marks, storage);
}

export function setVisited(id: string, visited: boolean, storage: Storage = localStorage, on: string = today()): void {
  const marks = readMarks(storage);
  const next: LibraryMark = { ...marks[id] };
  if (visited) next.visitedOn = on;
  else delete next.visitedOn;
  if (next.favourite || next.visitedOn) marks[id] = next;
  else delete marks[id];
  write(marks, storage);
}

/** Re-renders when marks change in this tab or another tab. */
export function useLibraryMarks(): LibraryMarks {
  const [marks, setMarks] = useState<LibraryMarks>(() => readMarks());
  useEffect(() => {
    const update = () => setMarks(readMarks());
    listeners.add(update);
    const onStorage = (e: StorageEvent) => {
      if (e.key === MARKS_KEY) update();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(update);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return marks;
}

export type MarkFilter = 'all' | 'favourites' | 'visited' | 'not-visited';

export function matchesMarkFilter(mark: LibraryMark | undefined, filter: MarkFilter): boolean {
  if (filter === 'favourites') return mark?.favourite === true;
  if (filter === 'visited') return mark?.visitedOn !== undefined;
  if (filter === 'not-visited') return mark?.visitedOn === undefined;
  return true;
}
