import { describe, expect, it, vi } from 'vitest';
import { fetchLibraryDataset, readLibraryNotes, saveLibraryNotes } from '@/data/libraries';
import {
  distinctAreas,
  filterLibraries,
  hasLocation,
  parseLibraryDataset,
  typesPresent,
  type Library,
  type LibraryDataset,
} from '@/domain/libraries';
import shippedJson from '../public/data/bengaluru-libraries.json';
import curatedJson from '../scripts/libraries/curated.json';
import { buildDataset, type CuratedFile, fromOsmElement, mergeLibraries, normaliseName, overpassQuery } from '../scripts/libraries/lib.mjs';

// Plain copies so tests can't change the imported modules.
const shipped = structuredClone(shippedJson) as unknown as LibraryDataset;
const curated = structuredClone(curatedJson) as unknown as CuratedFile;

function lib(over: Partial<Library>): Library {
  return {
    id: 'x',
    name: 'X',
    localName: null,
    type: null,
    area: null,
    address: null,
    landmark: null,
    lat: null,
    lng: null,
    operator: null,
    openingHours: null,
    website: null,
    description: null,
    osm: null,
    sources: [{ label: 'Somewhere', url: 'https://example.com' }],
    fieldSources: {},
    missing: [],
    ...over,
  };
}

describe('shipped library data', () => {
  const data = parseLibraryDataset(shipped);

  it('parses and has unique ids', () => {
    expect(data.libraries.length).toBeGreaterThan(0);
    const ids = data.libraries.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every library at least one source link', () => {
    for (const l of data.libraries) expect(l.sources.length, l.id).toBeGreaterThan(0);
  });

  it('notes every field that has no value instead of filling it in', () => {
    for (const l of data.libraries) {
      const missingFields = new Set(l.missing.map((m) => m.field));
      for (const f of ['type', 'area', 'address', 'operator', 'openingHours', 'website', 'description'] as const) {
        expect(missingFields.has(f), `${l.id}.${f}`).toBe(l[f] === null);
      }
      expect(missingFields.has('location'), `${l.id}.location`).toBe(!hasLocation(l));
    }
  });

  it('cites where each pinned location came from', () => {
    for (const l of data.libraries.filter(hasLocation)) {
      const from = l.fieldSources.lat;
      expect(from, l.id).toBeTruthy();
      expect(from === 'osm' || l.sources.some((s) => s.id === from), l.id).toBe(true);
    }
  });

  it('keeps OpenStreetMap attribution', () => {
    expect(data.attribution.join(' ')).toMatch(/OpenStreetMap contributors/);
    expect(data.attribution.join(' ')).toMatch(/ODbL/);
  });

  it('matches what the build script produces from curated.json', () => {
    const rebuilt = buildDataset({ curated, osmElements: [], generatedAt: shipped.generatedAt, osmStatus: shipped.osm });
    if (!shipped.osm.included) expect(rebuilt.libraries).toEqual(shipped.libraries);
    else for (const c of curated.libraries) expect(shipped.libraries.some((l) => l.name === c.name)).toBe(true);
  });
});

describe('parseLibraryDataset', () => {
  it('rejects a file of the wrong shape with a readable message', () => {
    expect(() => parseLibraryDataset({ version: 1, libraries: 'nope' })).toThrow(/not in the expected format/);
  });

  it('rejects a library without a source', () => {
    const bad = { ...shipped, libraries: [{ ...shipped.libraries[0], sources: [] }] };
    expect(() => parseLibraryDataset(bad)).toThrow(/libraries\.0\.sources/);
  });
});

describe('fetchLibraryDataset', () => {
  it('loads and validates the JSON file', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(shipped), { status: 200 }));
    const data = await fetchLibraryDataset(fetchMock as unknown as typeof fetch, './data/x.json');
    expect(fetchMock).toHaveBeenCalledWith('./data/x.json', { cache: 'no-cache' });
    expect(data.libraries.length).toBe(shipped.libraries.length);
  });

  it('reports a failed download', async () => {
    const fetchMock = vi.fn(async () => new Response('missing', { status: 404 }));
    await expect(fetchLibraryDataset(fetchMock as unknown as typeof fetch)).rejects.toThrow(/HTTP 404/);
  });
});

describe('filterLibraries', () => {
  const list = [
    lib({ id: 'a', name: 'State Central Library', area: 'Cubbon Park', type: 'public' }),
    lib({ id: 'b', name: 'Mythic Society Library', area: 'Nrupatunga Road', type: 'research', address: 'Daly Memorial Hall' }),
    lib({ id: 'c', name: 'Muslim Library', area: 'Shivajinagar', type: null }),
  ];
  const run = (f: Partial<Parameters<typeof filterLibraries>[1]>) =>
    filterLibraries(list, { search: '', type: 'all', area: '', ...f }).map((l) => l.id);

  it('searches name, area and address, all words', () => {
    expect(run({ search: 'cubbon' })).toEqual(['a']);
    expect(run({ search: 'daly hall' })).toEqual(['b']);
    expect(run({ search: 'library society' })).toEqual(['b']);
  });

  it('filters by type, including "type not given"', () => {
    expect(run({ type: 'research' })).toEqual(['b']);
    expect(run({ type: 'unknown' })).toEqual(['c']);
  });

  it('filters by area', () => {
    expect(run({ area: 'Shivajinagar' })).toEqual(['c']);
  });

  it('lists areas and types that appear', () => {
    expect(distinctAreas(list)).toEqual(['Cubbon Park', 'Nrupatunga Road', 'Shivajinagar']);
    expect(typesPresent(list)).toEqual({ types: ['public', 'research'], hasUnknown: true });
  });
});

describe('library notes', () => {
  it('saves, reads and clears notes per library', () => {
    saveLibraryNotes('a', 'Go on Saturday');
    expect(readLibraryNotes('a')).toBe('Go on Saturday');
    expect(readLibraryNotes('b')).toBe('');
    saveLibraryNotes('a', '   ');
    expect(readLibraryNotes('a')).toBe('');
  });
});

describe('build script helpers', () => {
  it('builds an Overpass query for libraries in the Bengaluru box', () => {
    expect(overpassQuery()).toContain('nwr["amenity"="library"](12.8,77.4,13.2,77.85)');
  });

  it('normalises names for matching', () => {
    expect(normaliseName('The Mythic Society Library')).toBe(normaliseName('Mythic Society, Bengaluru'));
  });

  it('reads only tags that exist from an OSM element', () => {
    const rec = fromOsmElement({
      type: 'way',
      id: 42,
      center: { lat: 12.97, lon: 77.59 },
      tags: { amenity: 'library', name: 'ರಾಜ್ಯ ಕೇಂದ್ರ ಗ್ರಂಥಾಲಯ', 'name:en': 'State Central Library', 'addr:suburb': 'Cubbon Park', website: 'javascript:alert(1)' },
    });
    expect(rec).toMatchObject({
      id: 'osm-way-42',
      name: 'State Central Library',
      localName: 'ರಾಜ್ಯ ಕೇಂದ್ರ ಗ್ರಂಥಾಲಯ',
      area: 'Cubbon Park',
      address: null,
      operator: null,
      website: null,
      lat: 12.97,
      lng: 77.59,
    });
    expect(fromOsmElement({ type: 'node', id: 1, lat: 1, lon: 2, tags: {} })).toBeNull();
  });

  it('fills only empty curated fields from a single matching OSM entry and keeps both sources', () => {
    const c = { ...lib({ id: 'scl', name: 'State Central Library', area: 'Cubbon Park' }) };
    const o = fromOsmElement({ type: 'node', id: 7, lat: 12.9, lon: 77.5, tags: { name: 'State Central Library', 'addr:suburb': 'Other', opening_hours: 'Tu-Su 08:00-20:00' } })!;
    const other = fromOsmElement({ type: 'node', id: 8, lat: 13, lon: 77.6, tags: { name: 'Some Reading Room' } })!;
    const [merged, rest] = mergeLibraries([c as never], [o, other]);
    expect(merged).toMatchObject({ id: 'scl', area: 'Cubbon Park', lat: 12.9, openingHours: 'Tu-Su 08:00-20:00' });
    expect(merged!.fieldSources).toMatchObject({ lat: 'osm', openingHours: 'osm' });
    expect(merged!.sources).toHaveLength(2);
    expect(rest!.id).toBe('osm-node-8');
  });

  it('does not merge when two OSM entries share the name', () => {
    const c = lib({ id: 'ccl', name: 'City Central Library' });
    const a = fromOsmElement({ type: 'node', id: 1, lat: 12.9, lon: 77.5, tags: { name: 'City Central Library' } })!;
    const b = fromOsmElement({ type: 'node', id: 2, lat: 12.95, lon: 77.55, tags: { name: 'City Central Library' } })!;
    const out = mergeLibraries([c as never], [a, b]);
    expect(out).toHaveLength(3);
    expect(out[0]!.lat).toBeNull();
  });
});
