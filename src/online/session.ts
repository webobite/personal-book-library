import Dexie from 'dexie';
import type { Session } from '@supabase/supabase-js';
import { db } from '@/db/database';
import { getSupabase } from './client';
import { isOnlineConfigured } from './config';
import { OnlineError, toOnlineError, unwrap } from './errors';
import { initialSession, setSync, useSession, type Profile } from './session-store';
import { deleteAllCovers, supabaseRemote } from './supabase-remote';
import { SyncOwnerError, clearLocalLibrary, forgetSync, localBookCount, readSyncState, syncOnce, writeSyncState } from './sync-engine';

/**
 * Signs people in and out and keeps the background work running while they are signed in:
 * library sync, the "I'm here" heartbeat, and the unread message count.
 */

const SYNC_DEBOUNCE_MS = 2000;
const SYNC_INTERVAL_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;
const UNREAD_MS = 30 * 1000;
const LIBRARY_CHANGE = /^idb:\/\/[^/]+\/(books|bookNotes|readingActivity|bookCovers)\//;

let started = false;
let currentUserId: string | null = null;
let stopBackground: (() => void) | null = null;

function visible(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

// ---------------------------------------------------------------------------------- sync runner

let syncTimer: ReturnType<typeof setTimeout> | undefined;
let syncRunning = false;
let syncAgain = false;
let syncAllowed = false;

export function scheduleSync(delay = SYNC_DEBOUNCE_MS): void {
  if (!syncAllowed) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void runSync(), delay);
}

export async function runSync(): Promise<void> {
  const userId = currentUserId;
  if (!userId || !syncAllowed) return;
  if (syncRunning) {
    syncAgain = true;
    return;
  }
  syncRunning = true;
  setSync({ status: 'syncing', message: undefined });
  try {
    const sb = await getSupabase();
    const result = await syncOnce(db, supabaseRemote(sb, userId), userId);
    if (currentUserId !== userId) return;
    setSync({ status: 'idle', lastSyncedAt: new Date().toISOString(), problems: result.problems });
  } catch (error) {
    if (error instanceof SyncOwnerError) {
      syncAllowed = false;
      setSync({ status: 'other-owner', message: error.message });
    } else {
      const e = toOnlineError(error);
      setSync({ status: e.reason === 'offline' ? 'offline' : 'error', message: e.message });
    }
  } finally {
    syncRunning = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync();
    }
  }
}

// ---------------------------------------------------------------------------------- profile

interface ProfileRow {
  id: string;
  display_name: string;
  role: 'member' | 'admin';
  disabled: boolean;
  listed: boolean;
}

function toProfile(row: ProfileRow): Profile {
  return { id: row.id, displayName: row.display_name, role: row.role, disabled: row.disabled, listed: row.listed };
}

export async function loadProfile(): Promise<Profile | null> {
  const sb = await getSupabase();
  const userId = currentUserId;
  if (!userId) return null;
  const data = unwrap(await sb.from('profiles').select('id,display_name,role,disabled,listed').eq('id', userId).maybeSingle());
  const profile = data ? toProfile(data as ProfileRow) : null;
  if (currentUserId === userId) useSession.setState({ profile });
  return profile;
}

export function validateDisplayName(name: string): string | null {
  const v = name.trim();
  if (v.length < 2) return 'Use at least 2 characters.';
  if (v.length > 40) return 'Use 40 characters or fewer.';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(v)) return 'Use letters, numbers and spaces.';
  if (/@/.test(v)) return "Don't use an email address. Everyone in the community can see this name.";
  return null;
}

export async function saveProfile(displayName: string, listed: boolean): Promise<Profile> {
  const problem = validateDisplayName(displayName);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  const userId = currentUserId;
  if (!userId) throw new OnlineError('signed-out', 'Sign in first.');
  // Insert the first time, update after that. An upsert would also try to rewrite the id column, which the
  // database doesn't let anyone update, so it is refused.
  const columns = 'id,display_name,role,disabled,listed';
  const fields = { display_name: displayName.trim(), listed };
  const update = () => sb.from('profiles').update(fields).eq('id', userId).select(columns).single();
  let { data, error } =
    useSession.getState().profile?.id === userId
      ? await update()
      : await sb
          .from('profiles')
          .insert({ id: userId, ...fields })
          .select(columns)
          .single();
  if (error?.code === '23505' && /profiles_pkey/.test(`${error.message} ${error.details ?? ''}`)) ({ data, error } = await update());
  if (error) {
    if (error.code === '23505') throw new OnlineError('taken', 'Someone already uses that name. Try another.');
    throw toOnlineError(error);
  }
  const profile = toProfile(data as ProfileRow);
  useSession.setState({ profile });
  void heartbeat();
  return profile;
}

// ---------------------------------------------------------------------------------- presence and unread

async function heartbeat(): Promise<void> {
  if (!currentUserId || !useSession.getState().profile || !visible()) return;
  try {
    const sb = await getSupabase();
    await sb.rpc('heartbeat');
  } catch {
    // Presence is best effort.
  }
}

export async function refreshUnread(): Promise<void> {
  if (!currentUserId || !useSession.getState().profile) return;
  try {
    const sb = await getSupabase();
    const { data } = await sb.rpc('my_conversations');
    const unread = ((data ?? []) as { unread: number }[]).reduce((sum, c) => sum + (c.unread ?? 0), 0);
    useSession.setState({ unread });
  } catch {
    // Shown again on the next check.
  }
}

function startBackground(): () => void {
  const onMutation = (parts: Record<string, unknown>) => {
    if (Object.keys(parts).some((k) => LIBRARY_CHANGE.test(k))) scheduleSync();
  };
  Dexie.on('storagemutated', onMutation);
  const onVisible = () => {
    if (!visible()) return;
    scheduleSync(0);
    void heartbeat();
    void refreshUnread();
  };
  const onOnline = () => scheduleSync(0);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  const syncInterval = setInterval(() => visible() && scheduleSync(0), SYNC_INTERVAL_MS);
  const heartbeatInterval = setInterval(() => void heartbeat(), HEARTBEAT_MS);
  const unreadInterval = setInterval(() => visible() && void refreshUnread(), UNREAD_MS);
  return () => {
    Dexie.on('storagemutated').unsubscribe(onMutation);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
    clearInterval(syncInterval);
    clearInterval(heartbeatInterval);
    clearInterval(unreadInterval);
    clearTimeout(syncTimer);
  };
}

// ---------------------------------------------------------------------------------- sign-in state

/** Decides whether this browser's library can sync with the account that just signed in. */
async function checkOwnership(userId: string): Promise<void> {
  const state = await readSyncState(db);
  if (state.ownerId === userId) {
    syncAllowed = true;
    setSync({ status: 'idle', lastSyncedAt: state.lastSyncedAt });
    scheduleSync(0);
    return;
  }
  if (state.ownerId) {
    syncAllowed = false;
    setSync({ status: 'other-owner', localBooks: await localBookCount(db) });
    return;
  }
  const books = await localBookCount(db);
  if (books === 0) {
    await writeSyncState(db, { ownerId: userId });
    syncAllowed = true;
    scheduleSync(0);
    return;
  }
  syncAllowed = false;
  setSync({ status: 'needs-decision', localBooks: books });
}

async function onSession(session: Session | null): Promise<void> {
  const user = session?.user;
  if (!user) {
    if (currentUserId === null && useSession.getState().phase === 'signed-out') return;
    currentUserId = null;
    syncAllowed = false;
    stopBackground?.();
    stopBackground = null;
    useSession.setState({ ...initialSession, phase: 'signed-out' });
    return;
  }
  if (currentUserId === user.id) return; // token refreshes need nothing new
  currentUserId = user.id;
  useSession.setState({ phase: 'signed-in', user: { id: user.id, email: user.email ?? '' }, profile: undefined, unread: 0, sync: { status: 'idle', problems: [] } });
  stopBackground?.();
  stopBackground = startBackground();
  try {
    await loadProfile();
  } catch {
    useSession.setState({ profile: null });
  }
  void heartbeat();
  void refreshUnread();
  await checkOwnership(user.id);
}

/**
 * Turns on the comments on library pages, using the same accounts. Comments are signed with the
 * reader's display name (the database sets it, whatever the browser sends).
 */
async function connectLibraryDiscussion(sb: Awaited<ReturnType<typeof getSupabase>>): Promise<void> {
  try {
    const [{ registerDiscussionBackend }, { createSupabaseDiscussionBackend }] = await Promise.all([
      import('@/features/libraries/discussion/backend'),
      import('@/features/libraries/discussion/supabase-backend'),
    ]);
    registerDiscussionBackend(
      createSupabaseDiscussionBackend(sb as unknown as Parameters<typeof createSupabaseDiscussionBackend>[0], {
        signInHref: '#/account',
        displayName: () => useSession.getState().profile?.displayName,
      }),
    );
  } catch {
    // The library pages then say discussion is off; nothing else depends on it.
  }
}

/** Called once at start-up. Does nothing when the site has no online mode. */
export async function startOnline(): Promise<void> {
  if (started) return;
  started = true;
  if (!isOnlineConfigured) {
    useSession.setState({ phase: 'off' });
    return;
  }
  useSession.setState({ phase: 'loading' });
  try {
    const sb = await getSupabase();
    void connectLibraryDiscussion(sb);
    sb.auth.onAuthStateChange((_event, session) => {
      // Supabase asks that its client isn't called from inside this callback.
      setTimeout(() => void onSession(session), 0);
    });
    const { data } = await sb.auth.getSession();
    await onSession(data.session);
    // A sign-in link leaves ?code= in the address; tidy it once it has been used.
    if (window.location.search.includes('code=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
  } catch {
    useSession.setState({ phase: 'signed-out' });
  }
}

// ---------------------------------------------------------------------------------- actions

function siteAddress(): string {
  return window.location.origin + window.location.pathname;
}

export function validateEmail(email: string): string | null {
  const v = email.trim();
  if (!v) return 'Enter your email address.';
  if (v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address.';
  return null;
}

/** Emails a one-time code (and a sign-in link). Creates the account on first use. */
export async function sendSignInCode(email: string): Promise<void> {
  const problem = validateEmail(email);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: siteAddress(), shouldCreateUser: true },
  });
  if (error) {
    if (error.status === 429) throw new OnlineError('limit', 'Too many sign-in emails. Wait a few minutes and try again.', error);
    throw toOnlineError(error);
  }
}

export async function verifySignInCode(email: string, code: string): Promise<void> {
  const token = code.replace(/\s/g, '');
  if (!/^\d{6,10}$/.test(token)) throw new OnlineError('invalid', 'Enter the code from the email.');
  const sb = await getSupabase();
  const { data, error } = await sb.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
  if (error) throw new OnlineError('invalid', 'That code is wrong or has expired. Ask for a new one.', error);
  await onSession(data.session);
}

/** Adds the books already in this browser to the account the person just signed in to. */
export async function mergeLocalIntoAccount(): Promise<void> {
  if (!currentUserId) return;
  await writeSyncState(db, { ownerId: currentUserId });
  syncAllowed = true;
  setSync({ status: 'idle', localBooks: undefined });
  await runSync();
}

/** Removes another account's library from this browser, then syncs the signed-in account. */
export async function replaceLocalWithAccount(): Promise<void> {
  if (!currentUserId) return;
  await clearLocalLibrary(db);
  await writeSyncState(db, { ownerId: currentUserId });
  syncAllowed = true;
  setSync({ status: 'idle', localBooks: undefined });
  await runSync();
}

/**
 * Signs out. With `keepOnDevice`, the library stays in this browser and picks up where it left
 * off when the same person signs in again. Without it, the library is removed from this browser
 * (it stays in the account).
 */
export async function signOut(keepOnDevice: boolean): Promise<void> {
  const sb = await getSupabase();
  if (syncAllowed) await runSync().catch(() => undefined); // send any last changes first
  syncAllowed = false;
  if (!keepOnDevice) await clearLocalLibrary(db);
  await sb.auth.signOut({ scope: 'local' });
  await onSession(null);
}

/**
 * Deletes the account and everything stored with it. The library in this browser is kept as a
 * local-only library, so nothing is lost by accident.
 */
export async function deleteAccount(): Promise<void> {
  const sb = await getSupabase();
  const userId = currentUserId;
  if (!userId) throw new OnlineError('signed-out', 'Sign in first.');
  syncAllowed = false;
  clearTimeout(syncTimer);
  await deleteAllCovers(sb, userId);
  unwrap(await sb.rpc('delete_my_account'));
  await forgetSync(db);
  await sb.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await onSession(null);
}
