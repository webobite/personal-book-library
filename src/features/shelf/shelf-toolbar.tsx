import { LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { useId } from 'react';
import { ChipGroup } from '@/components/common/chip-group';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FORMAT_LABELS, STATUS_LABELS } from '@/domain/labels';
import { SORT_KEYS, SORT_LABELS, activeFilterCount, type SortKey } from '@/domain/library-query';
import { BOOK_FORMATS, READING_STATUSES } from '@/domain/types';
import { useUiStore } from '@/stores/ui-store';
import { cn } from '@/lib/utils';

export function ShelfToolbar({
  genres,
  showStatusFilter,
  filtersOpen,
  onFiltersOpenChange,
}: {
  genres: string[];
  showStatusFilter: boolean;
  filtersOpen: boolean;
  onFiltersOpenChange: (open: boolean) => void;
}) {
  const filters = useUiStore((s) => s.filters);
  const sort = useUiStore((s) => s.sort);
  const view = useUiStore((s) => s.shelfView);
  const { setSearch, setSort, setShelfView, toggleStatus, toggleFormat, toggleGenre, setFavouritesOnly, clearFilters } =
    useUiStore.getState();
  const panelId = useId();
  const counted = showStatusFilter ? filters : { ...filters, statuses: [] };
  const count = activeFilterCount(counted);

  return (
    <div className="mb-5 grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Search by title, author or ISBN"
            placeholder="Search title, author or ISBN"
            value={filters.search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <NativeSelect
          aria-label="Sort by"
          className="h-9 w-auto"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
        >
          {SORT_KEYS.map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </NativeSelect>
        <Button
          variant="outline"
          aria-expanded={filtersOpen}
          aria-controls={panelId}
          onClick={() => onFiltersOpenChange(!filtersOpen)}
        >
          <SlidersHorizontal aria-hidden />
          Filters{count > 0 ? ` (${count})` : ''}
        </Button>
        <div role="group" aria-label="View" className="inline-flex rounded-md border p-0.5">
          {(
            [
              ['grid', LayoutGrid, 'Grid view'],
              ['list', List, 'List view'],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              aria-label={label}
              aria-pressed={view === value}
              onClick={() => setShelfView(value)}
              className={cn(
                'rounded-sm p-1.5 text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                view === value && 'bg-accent text-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {filtersOpen && (
        <section id={panelId} aria-label="Filters" className="grid gap-4 rounded-xl border bg-card p-4">
          {showStatusFilter && (
            <ChipGroup
              label="Status"
              options={READING_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
              selected={filters.statuses}
              onToggle={toggleStatus}
            />
          )}
          <ChipGroup
            label="Format"
            options={BOOK_FORMATS.map((f) => ({ value: f, label: FORMAT_LABELS[f] }))}
            selected={filters.formats}
            onToggle={toggleFormat}
          />
          {genres.length > 0 && (
            <ChipGroup label="Genre" options={genres.map((g) => ({ value: g, label: g }))} selected={filters.genres} onToggle={toggleGenre} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={filters.favouritesOnly}
                onChange={(e) => setFavouritesOnly(e.target.checked)}
              />
              Favourites only
            </label>
            {count > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X aria-hidden />
                Clear filters
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
