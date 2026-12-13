import { parseLibraryDataset, type LibraryDataset } from '@/domain/libraries';

/** Relative to index.html, so it works on GitHub Pages sub-paths. */
export const LIBRARY_DATA_URL = './data/bengaluru-libraries.json';

let cache: Promise<LibraryDataset> | undefined;

export async function fetchLibraryDataset(fetchImpl: typeof fetch = fetch, url = LIBRARY_DATA_URL): Promise<LibraryDataset> {
  const res = await fetchImpl(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load the library list (HTTP ${res.status}).`);
  return parseLibraryDataset(await res.json());
}

/** One fetch per page load, shared by the map page and each library page. */
export function loadLibraryDataset(): Promise<LibraryDataset> {
  cache ??= fetchLibraryDataset().catch((err) => {
    cache = undefined;
    throw err;
  });
  return cache;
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
