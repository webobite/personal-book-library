import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings } from '@/data/settings';
import type { SettingsMap } from '@/domain/types';

/** Live settings from IndexedDB. `undefined` while loading. */
export function useSettings(): SettingsMap | undefined {
  return useLiveQuery(getSettings, []);
}
