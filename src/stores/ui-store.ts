import { create } from 'zustand';
import type { ShelfView } from '@/domain/types';

/**
 * UI-only state. Library data is never copied here: IndexedDB stays the single
 * source of truth and is read through live queries.
 */
interface UiState {
  shelfView: ShelfView;
  /** True once the view has been initialised from the saved default. */
  shelfViewInitialised: boolean;
  setShelfView: (view: ShelfView) => void;
  initShelfView: (view: ShelfView) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  shelfView: 'grid',
  shelfViewInitialised: false,
  setShelfView: (shelfView) => set({ shelfView, shelfViewInitialised: true }),
  initShelfView: (shelfView) => {
    if (!get().shelfViewInitialised) set({ shelfView, shelfViewInitialised: true });
  },
}));
