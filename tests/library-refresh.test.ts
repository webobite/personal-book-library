import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRefreshedLibraries,
  loadLibraryDataset,
  refreshLibrariesFromOsm,
  resetLibraryDatasetCache,
  subscribeLibraryDataset,
} from '@/data/libraries';
import {
  OSM_CACHE_KEY,
  OVERPASS_ENDPOINTS,
  OVERPASS_URL,
  fetchOsmElements,
  mergeOsmIntoDataset,
  readOsmCache,
  withSavedOsm,
  writeOsmCache,
} from '@/data/library-refresh';
import type { LibraryDataset } from '@/domain/libraries';
import shippedJson from '../public/data/bengaluru-libraries.json';
import { applyOsmElements, stripOsm, type OsmElement } from '../scripts/libraries/lib.mjs';

const shipped = () => structuredClone(shippedJson) as unknown as LibraryDataset;

const elements: OsmElement[] = [
  // Same name as a hand-gathered entry: fills its gaps instead of adding a duplicate.
  {
    type: 'node',
    id: 101,
    lat: 12.9763,
    lon: 77.5929,
    tags: { amenity: 'library', name: 'State Central Library', opening_hours: 'Tu-Su 08:30-19:30', website: 'https://example.org/scl' },
  },
  // A new library only OpenStreetMap knows.
  {
    type: 'way',
    id: 202,
    center: { lat: 12.93, lon: 77.62 },
    tags: { amenity: 'library', name: 'Koramangala Reading Room', 'addr:suburb': 'Koramangala' },
  },
  // No name: skipped, nothing is invented for it.
  { type: 'node', id: 303, lat: 12.9, lon: 77.6, tags: { amenity: 'library' } },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('merging an OpenStreetMap answer into the shipped list', () => {
  it('adds new libraries and fills gaps only from real tags', () => {
    const base = shipped();
    const next = mergeOsmIntoDataset(base, { queriedAt: '2026-12-14T00:00:00.000Z', elements });
    expect(next.libraries).toHaveLength(base.libraries.length + 1);
    const scl = next.libraries.find((l) => l.id === 'state-central-library')!;
    expect(scl.lat).toBe(12.9763);
    // A value a cited source already gave is kept; OpenStreetMap only fills gaps.
    expect(scl.openingHours).toMatch(/closed Mondays/);
    expect(scl.website).toBe('https://example.org/scl');
    expect(scl.fieldSources.lat).toBe('osm');
    expect(scl.missing.some((m) => m.field === 'location')).toBe(false);
    expect(scl.sources.some((s) => s.url === 'https://www.openstreetmap.org/node/101')).toBe(true);
    const kora = next.libraries.find((l) => l.id === 'osm-way-202')!;
    expect(kora.area).toBe('Koramangala');
    expect(kora.missing.map((m) => m.field)).toContain('openingHours');
    expect(next.osm).toMatchObject({ included: true, fetchedIn: 'browser', elements: 3 });
  });

  it('a second refresh replaces the first instead of piling up', () => {
    const first = applyOsmElements(shipped(), elements, { queriedAt: '2026-12-14T00:00:00Z', fetchedIn: 'browser' });
    const second = applyOsmElements(first, [elements[0]!], { queriedAt: '2026-12-15T00:00:00Z', fetchedIn: 'browser' });
    expect(second.libraries.find((l) => l.id === 'osm-way-202')).toBeUndefined();
    const scl = second.libraries.find((l) => l.id === 'state-central-library')!;
    expect(scl.sources.filter((s) => s.id === 'osm')).toHaveLength(1);
  });

  it('stripOsm puts a library back to its hand-gathered values', () => {
    const merged = applyOsmElements(shipped(), elements, { queriedAt: '2026-12-14T00:00:00Z', fetchedIn: 'browser' });
    const scl = merged.libraries.find((l) => l.id === 'state-central-library')!;
    const back = stripOsm(scl)!;
    expect(back.lat).toBeNull();
    expect(back.website).toBeNull();
    expect(back.openingHours).toMatch(/closed Mondays/);
    expect(back.osm).toBeNull();
    expect(back.sources.every((s) => s.id !== 'osm')).toBe(true);
    expect(stripOsm(merged.libraries.find((l) => l.id === 'osm-way-202')!)).toBeNull();
    // Coordinates from a cited non-OSM source stay.
    const mythic = stripOsm(merged.libraries.find((l) => l.id === 'mythic-society-library')!)!;
    expect(mythic.lat).not.toBeNull();
  });
});

describe('fetchOsmElements', () => {
  it('posts the Bengaluru query to Overpass and keeps only the fields it needs', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ elements: [{ ...elements[0], extra: 'x' }] }));
    const out = await fetchOsmElements(fetchMock);
    expect(fetchMock).toHaveBeenCalledWith(OVERPASS_URL, expect.objectContaining({ method: 'POST' }));
    const body = fetchMock.mock.calls[0]![1].body as URLSearchParams;
    expect(body.get('data')).toContain('amenity"="library"');
    expect(out).toEqual([elements[0]]);
  });

  const fast = { retryDelayMs: 0 };

  it('falls back to the next server when one is busy or unreachable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 502))
      .mockResolvedValueOnce(jsonResponse({ elements: [elements[1]] }));
    expect(await fetchOsmElements(fetchMock, fast)).toEqual([elements[1]]);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([OVERPASS_ENDPOINTS[0], OVERPASS_ENDPOINTS[1]]);

    const flaky = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('net'))
      .mockResolvedValueOnce(jsonResponse({ elements: [], remark: 'runtime error: timeout' }))
      .mockResolvedValueOnce(jsonResponse({ elements: [elements[0]] }));
    expect(await fetchOsmElements(flaky, fast)).toEqual([elements[0]]);
    expect(flaky).toHaveBeenCalledTimes(3); // both servers, then the first one again
  });

  it('gives readable errors once every server has been tried twice', async () => {
    const busy = vi.fn(() => Promise.resolve(jsonResponse({}, 502)));
    await expect(fetchOsmElements(busy, fast)).rejects.toThrow(/busy right now \(HTTP 502\)/);
    expect(busy).toHaveBeenCalledTimes(OVERPASS_ENDPOINTS.length * 2);
    await expect(fetchOsmElements(vi.fn(() => Promise.resolve(jsonResponse({}, 429))), fast)).rejects.toThrow(/busy/);
    await expect(fetchOsmElements(vi.fn().mockRejectedValue(new TypeError('net')), fast)).rejects.toThrow(/Couldn't reach/);
    await expect(fetchOsmElements(vi.fn(() => Promise.resolve(jsonResponse({ elements: [], remark: 'timeout' }))), fast)).rejects.toThrow(
      /timeout/,
    );
    await expect(fetchOsmElements(vi.fn(() => Promise.resolve(jsonResponse({ nope: 1 }))), fast)).rejects.toThrow(/without a list/);
  });

  it('does not retry a request the server refuses outright', async () => {
    const bad = vi.fn(() => Promise.resolve(jsonResponse({}, 400)));
    await expect(fetchOsmElements(bad, fast)).rejects.toThrow(/HTTP 400/);
    expect(bad).toHaveBeenCalledTimes(1);
  });
});

describe('the copy kept in this browser', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips and ignores broken data', () => {
    expect(readOsmCache()).toBeNull();
    writeOsmCache({ queriedAt: '2026-12-14T00:00:00Z', elements });
    expect(readOsmCache()?.elements).toHaveLength(3);
    localStorage.setItem(OSM_CACHE_KEY, '{oops');
    expect(readOsmCache()).toBeNull();
  });

  it('is used unless the shared list has newer OpenStreetMap data', () => {
    writeOsmCache({ queriedAt: '2026-12-14T00:00:00Z', elements });
    expect(withSavedOsm(shipped()).libraries.length).toBe(shipped().libraries.length + 1);
    const newerShared = { ...shipped(), osm: { included: true, note: 'x', queriedAt: '2026-12-20T00:00:00Z' } };
    expect(withSavedOsm(newerShared).libraries.length).toBe(shipped().libraries.length);
  });
});

describe('refreshLibrariesFromOsm', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLibraryDatasetCache();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(url === OVERPASS_URL ? jsonResponse({ elements }) : jsonResponse(shipped())),
      ),
    );
  });

  it('updates the list, tells listeners, saves it, and can be undone', async () => {
    const listener = vi.fn();
    const stop = subscribeLibraryDataset(listener);
    const before = (await loadLibraryDataset()).libraries.length;
    const result = await refreshLibrariesFromOsm();
    expect(result).toMatchObject({ before, after: before + 1, fromOsm: 2, saved: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect((await loadLibraryDataset()).libraries.length).toBe(before + 1);

    // After a reload the saved copy is used again.
    resetLibraryDatasetCache();
    expect((await loadLibraryDataset()).libraries.length).toBe(before + 1);

    clearRefreshedLibraries();
    expect(listener).toHaveBeenCalledTimes(2);
    expect((await loadLibraryDataset()).libraries.length).toBe(before);
    expect(localStorage.getItem(OSM_CACHE_KEY)).toBeNull();
    stop();
    vi.unstubAllGlobals();
  });
});
