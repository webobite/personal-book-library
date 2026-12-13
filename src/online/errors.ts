/** The one error type the online layer throws. Messages are written for people. */
export type OnlineErrorReason = 'offline' | 'signed-out' | 'not-allowed' | 'limit' | 'not-found' | 'taken' | 'invalid' | 'unknown';

export class OnlineError extends Error {
  readonly reason: OnlineErrorReason;
  constructor(reason: OnlineErrorReason, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'OnlineError';
    this.reason = reason;
  }
}

interface PostgrestLike {
  code?: string;
  message?: string;
  details?: string | null;
  status?: number;
}

/** Messages raised by the database's own functions, safe to show as they are. */
const OWN_MESSAGE_CODES = new Set(['54000', 'P0002', '22023']);

export function toOnlineError(error: unknown): OnlineError {
  if (error instanceof OnlineError) return error;
  const e = (error ?? {}) as PostgrestLike & { name?: string };
  const message = typeof e.message === 'string' ? e.message : '';
  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    e.name === 'TypeError' ||
    /failed to fetch|networkerror|load failed|fetch failed/i.test(message)
  ) {
    return new OnlineError('offline', 'You seem to be offline. Your library is still saved in this browser.', error);
  }
  if (e.code && OWN_MESSAGE_CODES.has(e.code) && message) {
    const reason = e.code === '54000' ? 'limit' : e.code === 'P0002' ? 'not-found' : 'invalid';
    return new OnlineError(reason, message, error);
  }
  if (e.code === '42501') {
    // Our own functions explain themselves; row-level-security refusals get a plain sentence.
    const own = message && !/row-level security|permission denied/i.test(message);
    return new OnlineError('not-allowed', own ? message : "You don't have permission to do that.", error);
  }
  if (e.code === '23505') return new OnlineError('taken', 'That is already taken.', error);
  if (e.code === '23514' || e.code === '22P02' || e.code === '22001') {
    return new OnlineError('invalid', 'Something in that was too long or not allowed.', error);
  }
  if (e.code === 'PGRST301' || e.status === 401 || /jwt|not signed in/i.test(message)) {
    return new OnlineError('signed-out', 'Your sign-in has expired. Sign in again.', error);
  }
  return new OnlineError('unknown', message || 'Something went wrong. Try again.', error);
}

export function onlineErrorMessage(error: unknown): string {
  return toOnlineError(error).message;
}

/** Throws the error of a Supabase response, or returns its data. */
export function unwrap<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw toOnlineError(result.error);
  return result.data;
}
