import { create } from 'zustand';
import type { ThemePreference } from '@/domain/types';

/** localStorage mirror used only to apply the theme before React mounts (no flash). */
export const THEME_MIRROR_KEY = 'pbl-theme';

interface ThemeState {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

function readMirror(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_MIRROR_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch {
    return 'system';
  }
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: readMirror(),
  setPreference: (preference) => {
    try {
      localStorage.setItem(THEME_MIRROR_KEY, preference);
    } catch {
      // The mirror is optional; the source of truth is the settings table.
    }
    set({ preference });
  },
}));
