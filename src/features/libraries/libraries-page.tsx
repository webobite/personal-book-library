import { Check, Clock, Heart, LocateFixed, MapPin, MapPinOff, RefreshCw, Search, SearchX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import {
  distinctAreas,
  filterLibraries,
  hasLocation,
  LIBRARY_TYPE_LABELS,
  typesPresent,
  type Library,
  type LibraryDataset,
  type TypeFilter,
} from '@/domain/libraries';
import { clearRefreshedLibraries, refreshLibrariesFromOsm } from '@/data/libraries';
import { matchesMarkFilter, useLibraryMarks, type LibraryMark, type MarkFilter } from '@/data/library-marks';
import { distanceKm, formatDistance, openState, type OpenState } from '@/domain/opening-hours';
import { useLibraryDataset } from '@/hooks/use-library-dataset';
import { LibraryMap } from './library-map';
import { READERS_URL } from '@/lib/readers';
import { webLink } from '@/lib/safe-url';

type Place = { lat: number; lng: number };

function OpenBadge({ state }: { state: OpenState }) {
  if (state.status === 'open') {
    return (
      <Badge variant="outline" className="border-status-reading/50 text-status-reading">
        <Clock aria-hidden /> {state.until ? `Open until ${state.until}` : 'Open now'}
      </Badge>
    );
  }
  if (state.status === 'closed') return <Badge variant="outline">Closed now</Badge>;
  return null;
}

function LibraryRow({
  lib,
  open,
  distance,
  mark,
}: {
  lib: Library;
  open: OpenState;
  distance: number | null;
  mark: LibraryMark | undefined;
}) {
  return (
    <li>
      <Link
        to={`/libraries/${encodeURIComponent(lib.id)}`}
        className="flex items-start justify-between gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-accent"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-medium">
            {lib.name}
            {mark?.favourite && <Heart className="size-3.5 fill-brand text-brand" aria-label="Favourite" role="img" />}
            {mark?.visitedOn && <Check className="size-3.5 text-status-reading" aria-label="Visited" role="img" />}
          </span>
          <span className="block text-sm text-muted-foreground">
            {[
              distance !== null ? formatDistance(distance) : null,
              lib.area ?? 'Area not given',
              lib.type ? LIBRARY_TYPE_LABELS[lib.type] : 'Type not given',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {hasLocation(lib) ? (
            <Badge variant="secondary">
              <MapPin aria-hidden /> On map
            </Badge>
          ) : (
            <Badge variant="outline">
              <MapPinOff aria-hidden /> No location yet
            </Badge>
          )}
          <OpenBadge state={open} />
        </span>
      </Link>
    </li>
  );
}

/** The current time, updated every minute so "open now" stays right while the page is open. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error("This browser can't share your location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location wasn't shared, so the list can't be sorted by distance. You can allow it in your browser's site settings."
              : "Couldn't find your location. Try again in a moment.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
    );
  });
}

function AboutData({ data }: { data: LibraryDataset }) {
  const pinned = data.libraries.filter(hasLocation).length;
  return (
    <section aria-labelledby="about-data" className="mt-10 rounded-lg border bg-card shadow-[var(--shadow-paper)] p-5 text-sm">
      <h2 id="about-data" className="mb-2 font-semibold">
        About this data
      </h2>
      <p className="text-muted-foreground">
        {data.libraries.length} libraries, {pinned} with exact map coordinates. Every value comes from a named source; where a
        source gave nothing, the library page says so instead of guessing. Updated{' '}
        {new Date(data.generatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.
      </p>
      <p className="mt-2 text-muted-foreground">
        {data.osm.included
          ? `OpenStreetMap: ${data.osm.note}`
          : 'OpenStreetMap libraries are not in the shared list yet. Use "Refresh from OpenStreetMap" above to add them in this browser.'}
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        {data.sources.map((s) => (
          <li key={s.url}>
            <a href={webLink(s.url)} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
              {s.label}
            </a>
          </li>
        ))}
      </ul>
      {data.attribution.map((a) => (
        <p key={a} className="mt-2 text-xs text-muted-foreground">
          {a}
        </p>
      ))}
    </section>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function RefreshPanel({ data }: { data: LibraryDataset }) {
  const [busy, setBusy] = useState(false);
  const fetchedHere = data.osm.included && data.osm['fetchedIn'] === 'browser' && typeof data.osm.queriedAt === 'string';

  async function refresh() {
    setBusy(true);
    try {
      const r = await refreshLibrariesFromOsm();
      toast.success(`Found ${r.fromOsm} libraries on OpenStreetMap. The list now has ${r.after} libraries.`);
      if (!r.saved) toast.warning("This browser couldn't keep the new list, so it will reset when you reload.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The refresh did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="refresh-heading"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card shadow-[var(--shadow-paper)] px-4 py-3 text-sm"
    >
      <div className="min-w-0 flex-1">
        <h2 id="refresh-heading" className="font-medium">
          Update from OpenStreetMap
        </h2>
        <p className="text-muted-foreground" aria-live="polite">
          {busy
            ? 'Searching OpenStreetMap for every library around Bengaluru. This can take up to a minute.'
            : fetchedHere
              ? `Includes libraries fetched from OpenStreetMap in this browser on ${formatDate(data.osm.queriedAt as string)}. Other visitors see the shared list until it is updated on the site.`
              : data.osm.included
                ? `OpenStreetMap libraries were added to the shared list on ${formatDate(String(data.osm.queriedAt))}. Refresh to get the latest.`
                : 'Pull every library mapped on OpenStreetMap around Bengaluru into this list. Only real entries are added; gaps stay marked.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {fetchedHere && !busy && (
          <Button variant="ghost" size="sm" onClick={() => clearRefreshedLibraries()}>
            Remove refreshed data
          </Button>
        )}
        <Button size="sm" onClick={() => void refresh()} disabled={busy}>
          <RefreshCw aria-hidden className={busy ? 'animate-spin' : undefined} />
          {busy ? 'Refreshing…' : 'Refresh from OpenStreetMap'}
        </Button>
      </div>
    </section>
  );
}

export function LibrariesPage() {
  const state = useLibraryDataset();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [area, setArea] = useState('');
  const [openNow, setOpenNow] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [markFilter, setMarkFilter] = useState<MarkFilter>('all');
  const marks = useLibraryMarks();
  const now = useNow();

  const all = state.status === 'ready' ? state.data.libraries : undefined;
  const openStates = useMemo(() => new Map((all ?? []).map((l) => [l.id, openState(l.openingHours, now)])), [all, now]);
  const matching = useMemo(() => (all ? filterLibraries(all, { search, type, area }) : []), [all, search, type, area]);
  const marked = useMemo(() => matching.filter((l) => matchesMarkFilter(marks[l.id], markFilter)), [matching, marks, markFilter]);
  const visible = useMemo(
    () => (openNow ? marked.filter((l) => openStates.get(l.id)?.status === 'open') : marked),
    [marked, openNow, openStates],
  );
  const hoursUnknown = openNow ? marked.filter((l) => openStates.get(l.id)?.status === 'unknown').length : 0;

  async function toggleNearMe() {
    if (place) {
      setPlace(null);
      return;
    }
    setLocating(true);
    try {
      setPlace(await locate());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't find your location.");
    } finally {
      setLocating(false);
    }
  }
  const areas = useMemo(() => (all ? distinctAreas(all) : []), [all]);
  const types = useMemo(() => (all ? typesPresent(all) : { types: [], hasUnknown: false }), [all]);

  const header = (
    <PageHeader
      title="Bengaluru Libraries"
      description="A map of libraries in Bengaluru, built only from real, cited data."
      actions={
        <a className="text-sm underline underline-offset-2" href={READERS_URL} target="_blank" rel="noreferrer">
          Walk Cubbon Park's libraries in Readers of Bengaluru
        </a>
      }
    />
  );

  if (state.status === 'loading') {
    return (
      <>
        {header}
        <LoadingState rows={4} />
      </>
    );
  }
  if (state.status === 'error') {
    return (
      <>
        {header}
        <ErrorState
          title="Couldn't load the libraries"
          description={state.message}
          action={<Button onClick={() => window.location.reload()}>Try again</Button>}
        />
      </>
    );
  }

  const distanceTo = (l: Library) => (place && hasLocation(l) ? distanceKm(place, l) : null);
  const onMap = visible.filter(hasLocation);
  if (place) onMap.sort((a, b) => distanceKm(place, a) - distanceKm(place, b));
  const offMap = visible.filter((l) => !hasLocation(l));
  const row = (lib: Library) => (
    <LibraryRow
      key={lib.id}
      lib={lib}
      open={openStates.get(lib.id) ?? openState(null)}
      distance={distanceTo(lib)}
      mark={marks[lib.id]}
    />
  );

  return (
    <>
      {header}
      <RefreshPanel data={state.data} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Search libraries"
            placeholder="Search by name, area or address"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <NativeSelect aria-label="Area" value={area} onChange={(e) => setArea(e.target.value)} className="w-auto min-w-40">
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Library type"
          value={type}
          onChange={(e) => setType(e.target.value as TypeFilter)}
          className="w-auto min-w-40"
        >
          <option value="all">All types</option>
          {types.types.map((t) => (
            <option key={t} value={t}>
              {LIBRARY_TYPE_LABELS[t]}
            </option>
          ))}
          {types.hasUnknown && <option value="unknown">Type not given</option>}
        </NativeSelect>
        <NativeSelect
          aria-label="My libraries"
          value={markFilter}
          onChange={(e) => setMarkFilter(e.target.value as MarkFilter)}
          className="w-auto min-w-40"
        >
          <option value="all">All libraries</option>
          <option value="favourites">My favourites</option>
          <option value="visited">Visited</option>
          <option value="not-visited">Not visited yet</option>
        </NativeSelect>
        <Button variant={openNow ? 'default' : 'outline'} aria-pressed={openNow} onClick={() => setOpenNow((v) => !v)}>
          <Clock aria-hidden /> Open now
        </Button>
        <Button
          variant={place ? 'default' : 'outline'}
          aria-pressed={place !== null}
          disabled={locating}
          onClick={() => void toggleNearMe()}
        >
          <LocateFixed aria-hidden className={locating ? 'animate-pulse' : undefined} />
          {locating ? 'Finding you…' : 'Near me'}
        </Button>
      </div>

      <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
        Showing {visible.length} of {state.data.libraries.length} libraries · {onMap.length} on the map
        {place && ' · Nearest first. Your location stays in this browser and is not saved.'}
      </p>
      {openNow && (
        <p className="mb-3 text-sm text-muted-foreground">
          Open now uses Bengaluru time and each library's listed hours.
          {hoursUnknown > 0 &&
            ` ${hoursUnknown} ${hoursUnknown === 1 ? 'library is' : 'libraries are'} hidden because ${hoursUnknown === 1 ? 'its hours aren\'t' : 'their hours aren\'t'} given in a form the app can check.`}
        </p>
      )}

      <LibraryMap libraries={visible} label="Map of Bengaluru libraries" you={place} />

      {visible.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={SearchX}
          title="No libraries match"
          description={openNow ? 'No matching library is open right now, or its hours are unknown. Try clearing the filters.' : 'Try another name or area, or clear the filters.'}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch('');
                setType('all');
                setArea('');
                setOpenNow(false);
                setMarkFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <section aria-labelledby="on-map">
            <h2 id="on-map" className="mb-3 font-semibold">
              On the map ({onMap.length})
            </h2>
            {onMap.length === 0 ? (
              <p className="text-sm text-muted-foreground">None of these libraries has exact coordinates in its sources yet.</p>
            ) : (
              <ul className="grid gap-2">
                {onMap.map(row)}
              </ul>
            )}
          </section>
          <section aria-labelledby="off-map">
            <h2 id="off-map" className="mb-1 font-semibold">
              Not on the map yet ({offMap.length})
            </h2>
            <p className="mb-3 text-sm text-muted-foreground">
              Their sources give an area or landmark but no exact coordinates, so they aren't pinned.
            </p>
            <ul className="grid gap-2">
              {offMap.map(row)}
            </ul>
          </section>
        </div>
      )}

      <AboutData data={state.data} />
    </>
  );
}
