import { z } from 'zod';

/**
 * Bengaluru library data (public/data/bengaluru-libraries.json, built by scripts/libraries).
 * Values come only from real sources. A field no source gave is null and has a `missing` note.
 */
const sourceSchema = z.object({
  id: z.string().optional(),
  label: z.string(),
  url: z.string().url(),
});

const nullableText = z.string().nullable();

export const librarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  localName: nullableText,
  type: z.enum(['public', 'children', 'research', 'cultural', 'lending', 'private', 'community']).nullable(),
  area: nullableText,
  address: nullableText,
  landmark: nullableText,
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  operator: nullableText,
  openingHours: nullableText,
  website: nullableText,
  description: nullableText,
  osm: z.object({ type: z.string(), id: z.number(), url: z.string().url() }).nullable(),
  sources: z.array(sourceSchema).min(1),
  fieldSources: z.record(z.string(), z.string().nullable().optional()),
  missing: z.array(z.object({ field: z.string(), label: z.string(), note: z.string() })),
});

export const libraryDatasetSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string(),
  region: z.string(),
  osm: z.object({ included: z.boolean(), note: z.string(), queriedAt: z.string().optional(), elements: z.number().optional() }).passthrough(),
  attribution: z.array(z.string()),
  sources: z.array(sourceSchema),
  libraries: z.array(librarySchema),
});

export type Library = z.infer<typeof librarySchema>;
export type LibraryDataset = z.infer<typeof libraryDatasetSchema>;
export type LibraryType = NonNullable<Library['type']>;

export const LIBRARY_TYPE_LABELS: Record<LibraryType, string> = {
  public: 'Public library',
  children: "Children's library",
  research: 'Reference or research library',
  cultural: 'Cultural institute library',
  lending: 'Lending library',
  private: 'Private library',
  community: 'Community library',
};

/** Parses the JSON file. Throws a readable error when the file is not the expected shape. */
export function parseLibraryDataset(json: unknown): LibraryDataset {
  const result = libraryDatasetSchema.safeParse(json);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new Error(`Library data is not in the expected format (${first?.path.join('.') || 'root'}: ${first?.message}).`);
  }
  return result.data;
}

export function hasLocation(lib: Library): lib is Library & { lat: number; lng: number } {
  return lib.lat !== null && lib.lng !== null;
}

export type TypeFilter = 'all' | LibraryType | 'unknown';

export interface LibraryFilters {
  search: string;
  type: TypeFilter;
  area: string; // '' = every area
}

export function filterLibraries(libraries: Library[], { search, type, area }: LibraryFilters): Library[] {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
  return libraries.filter((lib) => {
    if (type === 'unknown' && lib.type !== null) return false;
    if (type !== 'all' && type !== 'unknown' && lib.type !== type) return false;
    if (area && lib.area !== area) return false;
    if (terms.length === 0) return true;
    const haystack = [lib.name, lib.localName, lib.area, lib.address, lib.landmark, lib.operator]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

export function distinctAreas(libraries: Library[]): string[] {
  return [...new Set(libraries.map((l) => l.area).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b));
}

export function typesPresent(libraries: Library[]): { types: LibraryType[]; hasUnknown: boolean } {
  const types = [...new Set(libraries.map((l) => l.type).filter((t): t is LibraryType => t !== null))];
  types.sort((a, b) => LIBRARY_TYPE_LABELS[a].localeCompare(LIBRARY_TYPE_LABELS[b]));
  return { types, hasUnknown: libraries.some((l) => l.type === null) };
}
