// In-app refresh: asks OpenStreetMap (Overpass API) for every library around Bengaluru from the
// visitor's own browser, and keeps the answer in this browser so it survives a reload.
import { applyOsmElements, overpassQuery, type OsmElement } from '../../scripts/libraries/lib.mjs';
import { parseLibraryDataset, type LibraryDataset } from '@/domain/libraries';

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const OSM_CACHE_KEY = 'bengaluru-libraries:osm-cache:v1';
const TIMEOUT_MS = 120_000;

export interface OsmCache {
  queriedAt: string;
  elements: OsmElement[];
}

function isElement(value: unknown): value is OsmElement {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.type === 'string' && typeof v.id === 'number';
}

/** Fetches raw library elements from Overpass. Throws a readable error on any failure. */
export async function fetchOsmElements(fetchImpl: typeof fetch = fetch): Promise<OsmElement[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(OVERPASS_URL, {
      method: 'POST',
      body: new URLSearchParams({ data: overpassQuery() }),
      signal: controller.signal,
    });
  } catch {
    throw new Error("Couldn't reach OpenStreetMap. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429 || res.status === 504) {
    throw new Error(`OpenStreetMap's server is busy right now (HTTP ${res.status}). Try again in a minute.`);
  }
  if (!res.ok) throw new Error(`OpenStreetMap answered with an error (HTTP ${res.status}).`);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error('OpenStreetMap sent an answer that could not be read.');
  }
  const body = json as { elements?: unknown; remark?: unknown };
  if (!Array.isArray(body.elements)) throw new Error('OpenStreetMap sent an answer without a list of places.');
  if (body.elements.length === 0 && typeof body.remark === 'string') {
    throw new Error(`OpenStreetMap could not finish the search: ${body.remark}`);
  }
  // Keep only the parts the app uses, so the copy kept in this browser stays small.
  return body.elements.filter(isElement).map((el) => ({
    type: el.type,
    id: el.id,
    ...(el.lat !== undefined ? { lat: el.lat } : {}),
    ...(el.lon !== undefined ? { lon: el.lon } : {}),
    ...(el.center ? { center: el.center } : {}),
    ...(el.tags ? { tags: el.tags } : {}),
  }));
}

export function readOsmCache(storage: Storage = localStorage): OsmCache | null {
  try {
    const raw = storage.getItem(OSM_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OsmCache>;
    if (typeof parsed.queriedAt !== 'string' || !Array.isArray(parsed.elements)) return null;
    return { queriedAt: parsed.queriedAt, elements: parsed.elements.filter(isElement) };
  } catch {
    return null;
  }
}

/** Returns false when the browser refused to store it (for example, storage is full). */
export function writeOsmCache(cache: OsmCache, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(OSM_CACHE_KEY, JSON.stringify(cache));
    return true;
  } catch {
    return false;
  }
}

export function clearOsmCache(storage: Storage = localStorage): void {
  storage.removeItem(OSM_CACHE_KEY);
}

export function mergeOsmIntoDataset(dataset: LibraryDataset, cache: OsmCache): LibraryDataset {
  return parseLibraryDataset(
    applyOsmElements(dataset, cache.elements, { queriedAt: cache.queriedAt, fetchedIn: 'browser' }),
  );
}

/**
 * Uses this browser's saved OpenStreetMap answer, unless the shared list on the site
 * already has newer OpenStreetMap data.
 */
export function withSavedOsm(dataset: LibraryDataset, storage: Storage = localStorage): LibraryDataset {
  const cache = readOsmCache(storage);
  if (!cache) return dataset;
  const shippedAt = dataset.osm.included ? dataset.osm.queriedAt : undefined;
  if (shippedAt && shippedAt >= cache.queriedAt) return dataset;
  try {
    return mergeOsmIntoDataset(dataset, cache);
  } catch {
    return dataset;
  }
}
