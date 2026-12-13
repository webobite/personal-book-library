import { db } from '@/db/database';
import { DEFAULT_SETTINGS, type SettingKey, type SettingsMap } from '@/domain/types';
import { toStorageError } from './errors';

export async function getSettings(): Promise<SettingsMap> {
  try {
    const rows = await db.settings.toArray();
    const result: SettingsMap = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      (result as Record<SettingKey, unknown>)[row.key] = row.value;
    }
    return result;
  } catch (error) {
    throw toStorageError(error);
  }
}

export async function setSetting<K extends SettingKey>(key: K, value: SettingsMap[K]): Promise<void> {
  try {
    await db.settings.put({ key, value });
  } catch (error) {
    throw toStorageError(error);
  }
}
