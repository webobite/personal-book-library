import { useEffect, useSyncExternalStore } from 'react';
import { useThemeStore } from '@/stores/theme-store';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeToSystem(callback: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function systemIsDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches;
}

/** The theme actually shown: the user's choice, or the device setting when set to system. */
export function useResolvedTheme(): 'light' | 'dark' {
  const preference = useThemeStore((s) => s.preference);
  const systemDark = useSyncExternalStore(subscribeToSystem, systemIsDark, () => false);
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

/** Keeps the `dark` class on <html> in step with the resolved theme. */
export function useApplyTheme(): void {
  const resolved = useResolvedTheme();
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }, [resolved]);
}
