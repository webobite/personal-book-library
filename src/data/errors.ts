export type StorageErrorReason = 'quota' | 'unavailable' | 'duplicate-isbn' | 'not-found' | 'invalid' | 'unknown';

/** The one error type the data layer throws. UI code maps `reason` to a message. */
export class StorageError extends Error {
  readonly reason: StorageErrorReason;
  readonly details?: Record<string, unknown>;

  constructor(reason: StorageErrorReason, message: string, details?: Record<string, unknown>, cause?: unknown) {
    super(message, { cause });
    this.name = 'StorageError';
    this.reason = reason;
    if (details) this.details = details;
  }
}

function errorName(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'name' in error && typeof error.name === 'string') return error.name;
  return undefined;
}

/** Converts Dexie / DOM errors into StorageError. Pass-through for StorageError. */
export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = errorName(error);
  const inner = error && typeof error === 'object' && 'inner' in error ? errorName(error.inner) : undefined;
  if (name === 'QuotaExceededError' || inner === 'QuotaExceededError') {
    return new StorageError('quota', 'Your browser has run out of storage space for this site.', undefined, error);
  }
  if (
    name === 'MissingAPIError' ||
    name === 'InvalidStateError' ||
    name === 'OpenFailedError' ||
    name === 'DatabaseClosedError'
  ) {
    return new StorageError('unavailable', 'Browser storage is not available.', undefined, error);
  }
  const message = error instanceof Error ? error.message : 'Unexpected storage error.';
  return new StorageError('unknown', message, undefined, error);
}

export function errorMessage(error: unknown): string {
  const e = toStorageError(error);
  switch (e.reason) {
    case 'quota':
      return 'Storage is full. Remove some cover images or free up space, then try again.';
    case 'unavailable':
      return 'This browser is blocking local storage for this site (private windows often do). Your library cannot be saved here.';
    default:
      return e.message;
  }
}

/** Runs a data-layer operation and converts anything it throws into a StorageError. */
export async function withStorageErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw toStorageError(error);
  }
}
