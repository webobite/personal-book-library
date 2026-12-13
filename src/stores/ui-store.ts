import { create } from 'zustand';
import { EMPTY_FILTERS, type LibraryFilters, type SortKey } from '@/domain/library-query';
import type { BookFormat, ReadingStatus, ShelfView } from '@/domain/types';

/**
 * UI-only state. Library data is never copied here: IndexedDB stays the single
 * source of truth and is read through live queries. Search, filters and sort
 * last for the browser session so they survive moving between screens.
 */
interface UiState {
  shelfView: ShelfView;
  /** True once the view has been initialised from the saved default. */
  shelfViewInitialised: boolean;
  filters: LibraryFilters;
  sort: SortKey;
  setShelfView: (view: ShelfView) => void;
  initShelfView: (view: ShelfView) => void;
  setSearch: (search: string) => void;
  toggleStatus: (status: ReadingStatus) => void;
  toggleFormat: (format: BookFormat) => void;
  toggleGenre: (genre: string) => void;
  setFavouritesOnly: (value: boolean) => void;
  clearFilters: () => void;
  setSort: (sort: SortKey) => void;
}

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export const useUiStore = create<UiState>((set, get) => ({
  shelfView: 'grid',
  shelfViewInitialised: false,
  filters: EMPTY_FILTERS,
  sort: 'recently_added',
  setShelfView: (shelfView) => set({ shelfView, shelfViewInitialised: true }),
  initShelfView: (shelfView) => {
    if (!get().shelfViewInitialised) set({ shelfView, shelfViewInitialised: true });
  },
  setSearch: (search) => set((s) => ({ filters: { ...s.filters, search } })),
  toggleStatus: (status) => set((s) => ({ filters: { ...s.filters, statuses: toggle(s.filters.statuses, status) } })),
  toggleFormat: (format) => set((s) => ({ filters: { ...s.filters, formats: toggle(s.filters.formats, format) } })),
  toggleGenre: (genre) => set((s) => ({ filters: { ...s.filters, genres: toggle(s.filters.genres, genre) } })),
  setFavouritesOnly: (favouritesOnly) => set((s) => ({ filters: { ...s.filters, favouritesOnly } })),
  clearFilters: () => set((s) => ({ filters: { ...EMPTY_FILTERS, search: s.filters.search } })),
  setSort: (sort) => set({ sort }),
}));
