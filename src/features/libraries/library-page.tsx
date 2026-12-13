import { ArrowLeft, Info, LibraryBig } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { readLibraryNotes, saveLibraryNotes } from '@/data/libraries';
import { hasLocation, LIBRARY_TYPE_LABELS, type Library } from '@/domain/libraries';
import { openState } from '@/domain/opening-hours';
import { useLibraryDataset } from '@/hooks/use-library-dataset';
import { LibraryMap } from './library-map';

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{value ?? <span className="text-muted-foreground italic">Not available, see Missing information</span>}</dd>
    </div>
  );
}

function HoursValue({ hours }: { hours: string | null }) {
  if (!hours) return null;
  const state = openState(hours);
  return (
    <>
      {hours}
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {state.status === 'open'
          ? `Open now${state.until ? ` until ${state.until}` : ''} (Bengaluru time)`
          : state.status === 'closed'
            ? 'Closed now (Bengaluru time)'
            : "The app can't tell if it's open now, because these hours are written as free text."}
      </span>
    </>
  );
}

function LocalNotes({ libraryId }: { libraryId: string }) {
  const [text, setText] = useState(() => readLibraryNotes(libraryId));
  return (
    <section aria-labelledby="my-notes" className="rounded-xl border bg-card p-5">
      <h2 id="my-notes" className="font-semibold">
        My notes
      </h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        Shared discussion for each library comes in a later stage. For now, notes stay in this browser only and aren't part of
        backups.
      </p>
      <Label htmlFor="library-notes" className="sr-only">
        My notes about this library
      </Label>
      <Textarea
        id="library-notes"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Visit plans, what you borrowed, what the reading room is like..."
      />
      <Button
        className="mt-3"
        onClick={() => {
          saveLibraryNotes(libraryId, text);
          toast.success('Notes saved in this browser');
        }}
      >
        Save notes
      </Button>
    </section>
  );
}

function LibraryDetails({ lib }: { lib: Library }) {
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-2">
        <Link to="/libraries">
          <ArrowLeft aria-hidden /> All libraries
        </Link>
      </Button>
      <header className="mb-6">
        <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">{lib.name}</h1>
        {lib.localName && <p className="mt-1 text-muted-foreground">{lib.localName}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant="secondary">{lib.type ? LIBRARY_TYPE_LABELS[lib.type] : 'Type not given'}</Badge>
          {lib.area && <Badge variant="outline">{lib.area}</Badge>}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid gap-6">
          {lib.description && <p className="leading-relaxed">{lib.description}</p>}
          <dl className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
            <Fact label="Address" value={lib.address} />
            <Fact label="Landmark" value={lib.landmark ?? 'None given'} />
            <Fact label="Who runs it" value={lib.operator} />
            <Fact label="Opening hours" value={lib.openingHours ? <HoursValue hours={lib.openingHours} /> : null} />
            <Fact
              label="Website"
              value={
                lib.website ? (
                  <a href={lib.website} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                    {lib.website.replace(/^https?:\/\//, '')}
                  </a>
                ) : null
              }
            />
            <Fact
              label="Coordinates"
              value={hasLocation(lib) ? `${lib.lat.toFixed(5)}, ${lib.lng.toFixed(5)}` : null}
            />
          </dl>

          {lib.missing.length > 0 && (
            <section aria-labelledby="missing" className="rounded-xl border border-dashed p-5">
              <h2 id="missing" className="mb-2 flex items-center gap-2 font-semibold">
                <Info className="size-4" aria-hidden /> Missing information
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {lib.missing.map((m) => (
                  <li key={m.field}>
                    <span className="font-medium">{m.label}:</span> {m.note}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="sources">
            <h2 id="sources" className="mb-2 font-semibold">
              Sources
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {lib.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <LocalNotes libraryId={lib.id} />
        </div>

        <aside>
          {hasLocation(lib) ? (
            <LibraryMap libraries={[lib]} zoom={16} label={`Map showing ${lib.name}`} className="isolate h-72 w-full overflow-hidden rounded-xl border" />
          ) : (
            <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
              Not on the map yet: no source gave exact coordinates for this library.
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

export function LibraryPage() {
  const { libraryId } = useParams();
  const state = useLibraryDataset();
  if (state.status === 'loading') return <LoadingState rows={4} />;
  if (state.status === 'error') return <ErrorState title="Couldn't load the libraries" description={state.message} />;
  const lib = state.data.libraries.find((l) => l.id === libraryId);
  if (!lib) {
    return (
      <EmptyState
        icon={LibraryBig}
        title="Library not found"
        description="It may have been renamed in the latest data."
        action={
          <Button asChild variant="outline">
            <Link to="/libraries">Back to all libraries</Link>
          </Button>
        }
      />
    );
  }
  return <LibraryDetails key={lib.id} lib={lib} />;
}
