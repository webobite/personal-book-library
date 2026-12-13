import { parseLibraryDataset, type LibraryDataset } from '@/domain/libraries';
import { clearOsmCache, fetchOsmElements, mergeOsmIntoDataset, withSavedOsm, writeOsmCache } from './library-refresh';

/** Relative to index.html, so it works on GitHub Pages sub-paths. */
export const LIBRARY_DATA_URL = './data/bengaluru-libraries.json';

let shipped: Promise<LibraryDataset> | undefined;
let current: Promise<LibraryDataset> | undefined;
const listeners = new Set<() => void>();

export async function fetchLibraryDataset(fetchImpl: typeof fetch = fetch, url = LIBRARY_DATA_URL): Promise<LibraryDataset> {
  const res = await fetchImpl(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load the library list (HTTP ${res.status}).`);
  return parseLibraryDataset(await res.json());
}

function loadShipped(): Promise<LibraryDataset> {
  shipped ??= fetchLibraryDataset().catch((err) => {
    shipped = undefined;
    throw err;
  });
  return shipped;
}

/** The list the pages show: the site's shared list plus any OpenStreetMap refresh made in this browser. */
export function loadLibraryDataset(): Promise<LibraryDataset> {
  current ??= loadShipped()
    .then((data) => withSavedOsm(data))
    .catch((err) => {
      current = undefined;
      throw err;
    });
  return current;
}

export function subscribeLibraryDataset(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: Promise<LibraryDataset>) {
  current = next;
  for (const l of listeners) l();
}

export interface RefreshResult {
  fromOsm: number;
  before: number;
  after: number;
  saved: boolean;
}

/** Fetches every library around Bengaluru from OpenStreetMap and merges it into the list. */
export async function refreshLibrariesFromOsm(fetchImpl: typeof fetch = fetch): Promise<RefreshResult> {
  const before = (await loadLibraryDataset()).libraries.length;
  const base = await loadShipped();
  const elements = await fetchOsmElements(fetchImpl);
  const cache = { queriedAt: new Date().toISOString(), elements };
  const next = mergeOsmIntoDataset(base, cache);
  const saved = writeOsmCache(cache);
  publish(Promise.resolve(next));
  return { fromOsm: next.libraries.filter((l) => l.osm !== null).length, before, after: next.libraries.length, saved };
}

/** Forgets this browser's refresh and goes back to the site's shared list. */
export function clearRefreshedLibraries(): void {
  clearOsmCache();
  publish(loadShipped());
}

/** For tests: forget the loaded lists. */
export function resetLibraryDatasetCache(): void {
  shipped = undefined;
  current = undefined;
}

const NOTES_PREFIX = 'library-notes:';

/** Personal notes about a library. Kept in this browser only (not in backups yet). */
export function readLibraryNotes(libraryId: string, storage: Storage = localStorage): string {
  return storage.getItem(NOTES_PREFIX + libraryId) ?? '';
}

export function saveLibraryNotes(libraryId: string, text: string, storage: Storage = localStorage): void {
  if (text.trim() === '') storage.removeItem(NOTES_PREFIX + libraryId);
  else storage.setItem(NOTES_PREFIX + libraryId, text);
}
