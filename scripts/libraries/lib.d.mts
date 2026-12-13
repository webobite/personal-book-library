// Types for lib.mjs so the TypeScript tests can import it.
export interface SourceRef { id?: string; label: string; url: string }
export interface LibraryRecord {
  id: string;
  name: string;
  localName: string | null;
  type: string | null;
  area: string | null;
  address: string | null;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
  operator: string | null;
  openingHours: string | null;
  website: string | null;
  description: string | null;
  osm: { type: string; id: number; url: string } | null;
  sources: SourceRef[];
  fieldSources: Record<string, string | null | undefined>;
  missing?: { field: string; label: string; note: string }[];
}
export interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}
export interface CuratedFile {
  sources: Record<string, { label: string; url: string }>;
  libraries: Array<Record<string, unknown> & { id: string; name: string; sources: string[] }>;
}
export const OSM_SOURCE: SourceRef;
export const BENGALURU_BBOX: [number, number, number, number];
export const FIELDS: string[];
export function overpassQuery(bbox?: number[]): string;
export function normaliseName(name: string): string;
export function fromOsmElement(el: OsmElement): LibraryRecord | null;
export function mergeLibraries(curated: LibraryRecord[], osm: LibraryRecord[]): LibraryRecord[];
export function withMissingNotes(lib: LibraryRecord): LibraryRecord & { missing: { field: string; label: string; note: string }[] };
export function buildDataset(input: {
  curated: CuratedFile;
  osmElements: OsmElement[];
  generatedAt: string;
  osmStatus: { included: boolean; note: string; [k: string]: unknown };
}): { libraries: Array<LibraryRecord & { missing: { field: string; label: string; note: string }[] }>; [k: string]: unknown };
export function stripOsm(lib: LibraryRecord): LibraryRecord | null;
export function applyOsmElements<D extends { libraries: LibraryRecord[] }>(
  dataset: D,
  osmElements: OsmElement[],
  options: { queriedAt: string; fetchedIn: 'browser' | 'build' },
): D & {
  osm: { included: true; queriedAt: string; elements: number; fetchedIn: 'browser' | 'build'; note: string };
  libraries: Array<LibraryRecord & { missing: { field: string; label: string; note: string }[] }>;
};
