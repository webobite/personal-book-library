// Pure helpers for building public/data/bengaluru-libraries.json.
// Rule for this data set: real values only. A field no source gives stays null and
// gets a "missing" note that the app shows on the library's page. Nothing is guessed.

export const OSM_SOURCE = {
  id: 'osm',
  label: 'OpenStreetMap contributors (ODbL 1.0)',
  url: 'https://www.openstreetmap.org/copyright',
};

/** Bounding box (south, west, north, east) around Bengaluru Urban used for the OpenStreetMap query. */
export const BENGALURU_BBOX = [12.8, 77.4, 13.2, 77.85];

export const FIELDS = ['type', 'area', 'address', 'lat', 'lng', 'operator', 'openingHours', 'website', 'description'];

const FIELD_LABELS = {
  type: 'Library type',
  area: 'Area',
  address: 'Street address',
  lat: 'Map location',
  lng: 'Map location',
  operator: 'Who runs it',
  openingHours: 'Opening hours',
  website: 'Website',
  description: 'Description',
};

export function overpassQuery(bbox = BENGALURU_BBOX) {
  const b = bbox.join(',');
  return `[out:json][timeout:90];nwr["amenity"="library"](${b});out center tags;`;
}

/** Lower-case, drop punctuation and filler words so "The Mythic Society Library" matches "Mythic Society Library". */
export function normaliseName(name) {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['the', 'library', 'libraries', 'bengaluru', 'bangalore'].includes(w))
    .join(' ');
}

function slug(text) {
  return normaliseName(text).replace(/ /g, '-').slice(0, 60) || 'library';
}

function clean(value) {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s === '' ? null : s;
}

/** Turns one Overpass element into a library record. Only tags that exist are used. */
export function fromOsmElement(el) {
  const t = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat ?? null;
  const lng = el.lon ?? el.center?.lon ?? null;
  const name = clean(t['name:en']) ?? clean(t.name);
  if (!name || lat === null || lng === null) return null;
  const street = [clean(t['addr:housenumber']), clean(t['addr:street'])].filter(Boolean).join(' ');
  const addressParts = [street || null, clean(t['addr:suburb']), clean(t['addr:city']), clean(t['addr:postcode'])].filter(Boolean);
  const address = clean(t['addr:full']) ?? (street ? addressParts.join(', ') : null);
  const area = clean(t['addr:suburb']) ?? clean(t['addr:neighbourhood']) ?? clean(t['addr:district']) ?? null;
  let type = null;
  if (t['operator:type'] === 'government' || t['operator:type'] === 'public') type = 'public';
  else if (t['operator:type'] === 'private') type = 'private';
  else if (t['operator:type'] === 'community') type = 'community';
  else if (t.library === 'children' || t['library:type'] === 'children') type = 'children';
  const website = clean(t.website) ?? clean(t['contact:website']);
  return {
    id: `osm-${el.type}-${el.id}`,
    name,
    localName: clean(t.name) && clean(t.name) !== name ? clean(t.name) : null,
    type,
    area,
    address,
    landmark: null,
    lat: Number(lat),
    lng: Number(lng),
    operator: clean(t.operator),
    openingHours: clean(t.opening_hours),
    website: website && /^https?:\/\//i.test(website) ? website : null,
    description: clean(t.description),
    osm: { type: el.type, id: el.id, url: `https://www.openstreetmap.org/${el.type}/${el.id}` },
    sources: [{ ...OSM_SOURCE, url: `https://www.openstreetmap.org/${el.type}/${el.id}` }],
    fieldSources: { lat: 'osm', lng: 'osm' },
  };
}

function curatedRecord(lib, sourceTable) {
  const sources = lib.sources.map((key) => {
    const s = sourceTable[key];
    if (!s) throw new Error(`Unknown source "${key}" on ${lib.id}`);
    return { id: key, label: s.label, url: s.url };
  });
  const out = {
    id: lib.id,
    name: lib.name,
    localName: null,
    type: lib.type ?? null,
    area: lib.area ?? null,
    address: lib.address ?? null,
    landmark: lib.landmark ?? null,
    lat: lib.lat ?? null,
    lng: lib.lng ?? null,
    operator: lib.operator ?? null,
    openingHours: lib.openingHours ?? null,
    website: lib.website ?? null,
    description: lib.description ?? null,
    osm: null,
    sources,
    fieldSources: {},
  };
  if (out.lat !== null) {
    out.fieldSources.lat = lib.coordinatesSource;
    out.fieldSources.lng = lib.coordinatesSource;
  }
  return out;
}

/**
 * Merges hand-gathered entries with OpenStreetMap ones. A curated entry takes an OSM entry's
 * values only for fields it lacks, and only when exactly one OSM library has the same normalised name.
 */
export function mergeLibraries(curated, osm) {
  const byName = new Map();
  for (const o of osm) {
    const key = normaliseName(o.name);
    byName.set(key, [...(byName.get(key) ?? []), o]);
  }
  const used = new Set();
  const merged = curated.map((c) => {
    const matches = byName.get(normaliseName(c.name)) ?? [];
    if (matches.length !== 1) return c;
    const o = matches[0];
    used.add(o.id);
    const next = { ...c, osm: o.osm, sources: [...c.sources, ...o.sources], fieldSources: { ...c.fieldSources } };
    for (const f of FIELDS) {
      if (next[f] === null && o[f] !== null) {
        next[f] = o[f];
        next.fieldSources[f] = 'osm';
      }
    }
    return next;
  });
  return [...merged, ...osm.filter((o) => !used.has(o.id))];
}

/** Adds a plain-language note for every field no source gave. */
export function withMissingNotes(lib) {
  const missing = [];
  const sourceNames = lib.sources.map((s) => s.label.split(',')[0]).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  for (const f of FIELDS) {
    if (f === 'lng') continue;
    if (lib[f] === null || (f === 'lat' && lib.lng === null)) {
      missing.push({
        field: f === 'lat' ? 'location' : f,
        label: FIELD_LABELS[f],
        note:
          f === 'lat'
            ? `No source gave exact coordinates (checked: ${sourceNames}), so this library is listed but not pinned on the map.`
            : `Not given by the sources checked (${sourceNames}).`,
      });
    }
  }
  return { ...lib, missing };
}

export function buildDataset({ curated, osmElements, generatedAt, osmStatus }) {
  const curatedRecords = curated.libraries.map((l) => curatedRecord(l, curated.sources));
  const osmRecords = (osmElements ?? []).map(fromOsmElement).filter(Boolean);
  const seen = new Set();
  const libraries = mergeLibraries(curatedRecords, osmRecords)
    .map((l) => {
      let id = l.id;
      if (seen.has(id)) id = `${id}-${slug(l.name)}`;
      seen.add(id);
      return withMissingNotes({ ...l, id });
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    version: 1,
    generatedAt,
    region: 'Bengaluru',
    osm: osmStatus,
    attribution: [
      'Map data and library locations from OpenStreetMap: © OpenStreetMap contributors, available under the Open Database Licence (ODbL 1.0).',
      'Hand-gathered entries cite their own sources on each library page; facts are summarised in our own words.',
    ],
    sources: [OSM_SOURCE, ...Object.entries(curated.sources).map(([id, s]) => ({ id, ...s }))],
    libraries,
  };
}

/**
 * Removes everything an earlier OpenStreetMap merge added, so fresh OSM data can be merged
 * again without stale values. Returns null for libraries that came only from OpenStreetMap.
 */
export function stripOsm(lib) {
  if (lib.id.startsWith('osm-')) return null;
  const next = { ...lib, osm: null, fieldSources: {} };
  for (const [field, source] of Object.entries(lib.fieldSources ?? {})) {
    if (source === 'osm') next[field] = null;
    else next.fieldSources[field] = source;
  }
  next.sources = lib.sources.filter((s) => s.id !== 'osm');
  delete next.missing;
  return next;
}

/**
 * Merges a fresh OpenStreetMap answer into an already-built data set (used by the app's
 * refresh button). Same rules as the build script: real values only, notes for every gap.
 */
export function applyOsmElements(dataset, osmElements, { queriedAt, fetchedIn }) {
  const base = dataset.libraries.map(stripOsm).filter(Boolean);
  const osmRecords = osmElements.map(fromOsmElement).filter(Boolean);
  const seen = new Set();
  const libraries = mergeLibraries(base, osmRecords)
    .map((l) => {
      let id = l.id;
      if (seen.has(id)) id = `${id}-${slug(l.name)}`;
      seen.add(id);
      return withMissingNotes({ ...l, id });
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    ...dataset,
    osm: {
      included: true,
      queriedAt,
      elements: osmElements.length,
      fetchedIn,
      note: `${osmRecords.length} libraries with a name and location came from OpenStreetMap on ${queriedAt.slice(0, 10)}.`,
    },
    libraries,
  };
}
