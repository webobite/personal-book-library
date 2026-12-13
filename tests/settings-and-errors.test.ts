import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { StorageError, errorMessage, toStorageError } from '@/data/errors';
import { getSettings, setSetting } from '@/data/settings';
import { DEFAULT_SETTINGS } from '@/domain/types';

describe('settings', () => {
  beforeEach(async () => {
    await db.settings.clear();
  });

  it('returns defaults when nothing is saved', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves and reads back each setting', async () => {
    await setSetting('theme', 'dark');
    await setSetting('defaultView', 'list');
    expect(await getSettings()).toMatchObject({ theme: 'dark', defaultView: 'list' });
  });
});

describe('toStorageError', () => {
  it('maps a quota error', () => {
    const quota = new DOMException('full', 'QuotaExceededError');
    expect(toStorageError(quota).reason).toBe('quota');
    expect(errorMessage(quota)).toMatch(/storage is full/i);
  });

  it('maps a Dexie error that wraps a quota error', () => {
    const wrapped = { name: 'AbortError', inner: { name: 'QuotaExceededError' } };
    expect(toStorageError(wrapped).reason).toBe('quota');
  });

  it('passes a StorageError through unchanged', () => {
    const original = new StorageError('duplicate-isbn', 'dup');
    expect(toStorageError(original)).toBe(original);
  });

  it('maps unknown errors', () => {
    expect(toStorageError(new Error('boom')).reason).toBe('unknown');
  });
});
