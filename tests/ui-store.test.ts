import { beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_FILTERS } from '@/domain/library-query';
import { useUiStore } from '@/stores/ui-store';

beforeEach(() => {
  useUiStore.setState({ filters: EMPTY_FILTERS, sort: 'recently_added', shelfView: 'grid', shelfViewInitialised: false });
});

describe('ui store', () => {
  it('toggles filters on and off and keeps the search when clearing', () => {
    const s = useUiStore.getState();
    s.setSearch('stick');
    s.toggleStatus('reading');
    s.toggleStatus('completed');
    s.toggleStatus('reading');
    s.toggleFormat('ebook');
    s.toggleGenre('Psychology');
    s.setFavouritesOnly(true);
    expect(useUiStore.getState().filters).toEqual({
      search: 'stick',
      statuses: ['completed'],
      formats: ['ebook'],
      genres: ['Psychology'],
      favouritesOnly: true,
    });
    useUiStore.getState().clearFilters();
    expect(useUiStore.getState().filters).toEqual({ ...EMPTY_FILTERS, search: 'stick' });
  });

  it('uses the saved default view only until the user picks one', () => {
    useUiStore.getState().initShelfView('list');
    expect(useUiStore.getState().shelfView).toBe('list');
    useUiStore.getState().setShelfView('grid');
    useUiStore.getState().initShelfView('list');
    expect(useUiStore.getState().shelfView).toBe('grid');
  });

  it('changes the sort', () => {
    useUiStore.getState().setSort('rating');
    expect(useUiStore.getState().sort).toBe('rating');
  });
});
