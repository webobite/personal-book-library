#!/usr/bin/env node
// Regenerates public/data/bengaluru-libraries.json.
//   node scripts/libraries/build-libraries.mjs           curated entries + OpenStreetMap (needs network)
//   node scripts/libraries/build-libraries.mjs --no-osm  curated entries only, keeps the previous OSM status
// OpenStreetMap data is fetched once from the public Overpass API and is ODbL licensed.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildDataset, overpassQuery } from './lib.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const out = path.join(root, 'public/data/bengaluru-libraries.json');
const curated = JSON.parse(await readFile(path.join(import.meta.dirname, 'curated.json'), 'utf8'));
const useOsm = !process.argv.includes('--no-osm');
const endpoint = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';

let osmElements = [];
let osmStatus = { included: false, note: 'OpenStreetMap was not queried for this build.' };
if (useOsm) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'personal-book-library data refresh (github.com/webobite/personal-book-library)',
    },
    body: new URLSearchParams({ data: overpassQuery() }),
  });
  if (!res.ok) throw new Error(`Overpass API answered ${res.status}`);
  const json = await res.json();
  osmElements = json.elements ?? [];
  osmStatus = {
    included: true,
    queriedAt: new Date().toISOString(),
    query: overpassQuery(),
    elements: osmElements.length,
    note: 'All OpenStreetMap objects tagged amenity=library inside the Bengaluru bounding box.',
  };
} else {
  try {
    const previous = JSON.parse(await readFile(out, 'utf8'));
    if (previous.osm) osmStatus = previous.osm;
  } catch {
    // first build
  }
}

const dataset = buildDataset({ curated, osmElements, generatedAt: new Date().toISOString(), osmStatus });
if (!useOsm && osmStatus.included) {
  throw new Error('Refusing to drop OpenStreetMap entries: run with network, without --no-osm.');
}
await writeFile(out, `${JSON.stringify(dataset, null, 2)}\n`);
const pinned = dataset.libraries.filter((l) => l.lat !== null).length;
console.log(`Wrote ${dataset.libraries.length} libraries (${pinned} with map coordinates) to ${path.relative(root, out)}`);
