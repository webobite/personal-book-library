// In-app refresh: asks OpenStreetMap (Overpass API) for every library around Bengaluru from the
// visitor's own browser, and keeps the answer in this browser so it survives a reload.
import { applyOsmElements, overpassQuery, type OsmElement } from '../../scripts/libraries/lib.mjs';
import { parseLibraryDataset, type LibraryDataset } from '@/domain/libraries';

/**
 * Public Overpass servers, tried in order. Private.coffee asks for no key and has no rate limit;
 * the main FOSSGIS server is the fallback, since it prefers not to carry website traffic and
 * often answers 502/504 when busy. List: https://wiki.openstreetmap.org/wiki/Overpass_API
 */
export const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
] as const;
export const OVERPASS_URL = OVERPASS_ENDPOINTS[0];
export const OSM_CACHE_KEY = 'bengaluru-libraries:osm-cache:v1';
const TIMEOUT_MS = 90_000;
/** Statuses that mean the server is busy or down for a moment, so another try may work. */
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export interface OsmCache {
  queriedAt: string;
  elements: OsmElement[];
}

function isElement(value: unknown): value is OsmElement {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.type === 'string' && typeof v.id === 'number';
}

class RetryableError extends Error {}

async function queryOnce(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      body: new URLSearchParams({ data: overpassQuery() }),
      signal: controller.signal,
    });
  } catch {
    throw new RetryableError("Couldn't reach OpenStreetMap. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (RETRYABLE.has(res.status)) {
    throw new RetryableError(`OpenStreetMap's search servers are busy right now (HTTP ${res.status}). Try again in a few minutes.`);
  }
  if (!res.ok) throw new Error(`OpenStreetMap answered with an error (HTTP ${res.status}).`);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new RetryableError('OpenStreetMap sent an answer that could not be read.');
  }
  const body = json as { elements?: unknown; remark?: unknown };
  if (!Array.isArray(body.elements)) throw new RetryableError('OpenStreetMap sent an answer without a list of places.');
  if (body.elements.length === 0 && typeof body.remark === 'string') {
    // Usually a timeout or "too busy" note from that server.
    throw new RetryableError(`OpenStreetMap could not finish the search: ${body.remark}`);
  }
  return body.elements;
}

/**
 * Fetches raw library elements from Overpass, trying each public server and then each once more
 * after a short pause. Throws a readable error when none answers.
 */
export async function fetchOsmElements(
  fetchImpl: typeof fetch = fetch,
  { endpoints = OVERPASS_ENDPOINTS as readonly string[], retryDelayMs = 2000 } = {},
): Promise<OsmElement[]> {
  let lastError: Error = new Error("Couldn't reach OpenStreetMap.");
  const attempts = [...endpoints, ...endpoints];
  for (const [i, url] of attempts.entries()) {
    if (i === endpoints.length && retryDelayMs > 0) await new Promise((r) => setTimeout(r, retryDelayMs));
    try {
      const elements = (await queryOnce(fetchImpl, url)) as unknown[];
      // Keep only the parts the app uses, so the copy kept in this browser stays small.
      return elements.filter(isElement).map((el) => ({
        type: el.type,
        id: el.id,
        ...(el.lat !== undefined ? { lat: el.lat } : {}),
        ...(el.lon !== undefined ? { lon: el.lon } : {}),
        ...(el.center ? { center: el.center } : {}),
        ...(el.tags ? { tags: el.tags } : {}),
      }));
    } catch (err) {
      if (!(err instanceof RetryableError)) throw err;
      lastError = err;
    }
  }
  throw new Error(lastError.message);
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
