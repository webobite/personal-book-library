import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDiscussionBackend, registerDiscussionBackend, validateComment } from '@/features/libraries/discussion/backend';
import { createSupabaseDiscussionBackend, type SupabaseLike } from '@/features/libraries/discussion/supabase-backend';

type Call = { method: string; args: unknown[] };

/** A tiny stand-in for the Supabase client that records calls and returns set results. */
function fakeClient(result: { data: unknown; error: { message: string } | null }, user: { id: string; user_metadata?: Record<string, unknown> } | null = null) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'single', 'insert', 'delete']) {
    builder[m] = (...args: unknown[]) => {
      calls.push({ method: m, args });
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  const removeChannel = vi.fn();
  const subscribe = vi.fn();
  const on = vi.fn(() => ({ subscribe }));
  const client = {
    auth: {
      getUser: () => Promise.resolve({ data: { user } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: (table: string) => {
      calls.push({ method: 'from', args: [table] });
      return builder;
    },
    channel: vi.fn(() => ({ on })),
    removeChannel,
  } as unknown as SupabaseLike;
  return { client, calls, on, subscribe, removeChannel };
}

const row = { id: 'c1', library_id: 'mythic-society-library', user_id: 'u1', display_name: 'Asha', body: 'Quiet reading room.', created_at: '2026-12-14T05:00:00Z' };

describe('supabase discussion backend', () => {
  it('lists newest first for one library and maps the columns', async () => {
    const { client, calls } = fakeClient({ data: [row], error: null });
    const backend = createSupabaseDiscussionBackend(client, { signInHref: '#/account' });
    const list = await backend.list('mythic-society-library');
    expect(list).toEqual([{ id: 'c1', libraryId: 'mythic-society-library', userId: 'u1', displayName: 'Asha', body: 'Quiet reading room.', createdAt: '2026-12-14T05:00:00Z' }]);
    expect(calls).toContainEqual({ method: 'from', args: ['library_comments'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['library_id', 'mythic-society-library'] });
    expect(calls).toContainEqual({ method: 'order', args: ['created_at', { ascending: false }] });
  });

  it('posts trimmed text and never sends a user id (the database sets it)', async () => {
    const { client, calls } = fakeClient({ data: row, error: null });
    const backend = createSupabaseDiscussionBackend(client, { signInHref: '#/account' });
    await backend.post('mythic-society-library', { id: 'u1', displayName: 'Asha' }, '  Quiet reading room.  ');
    const insert = calls.find((c) => c.method === 'insert');
    expect(insert?.args[0]).toEqual({ library_id: 'mythic-society-library', display_name: 'Asha', body: 'Quiet reading room.' });
  });

  it('hides database details in errors but keeps the rate-limit message', async () => {
    const hidden = createSupabaseDiscussionBackend(fakeClient({ data: null, error: { message: 'relation "x" violates policy' } }).client, { signInHref: '#' });
    await expect(hidden.list('a')).rejects.toThrow("Couldn't load the discussion. Try again later.");
    const limited = createSupabaseDiscussionBackend(fakeClient({ data: null, error: { message: 'Too many comments in a short time. Please wait a minute.' } }).client, { signInHref: '#' });
    await expect(limited.post('a', { id: 'u', displayName: 'U' }, 'hi')).rejects.toThrow(/Too many comments/);
  });

  it('never shows an email as a name', async () => {
    const withEmail = fakeClient({ data: null, error: null }, { id: 'u1', user_metadata: { display_name: 'asha@example.com' } });
    expect(await createSupabaseDiscussionBackend(withEmail.client, { signInHref: '#' }).getUser()).toEqual({ id: 'u1', displayName: 'Reader' });
    const named = fakeClient({ data: null, error: null }, { id: 'u1', user_metadata: { display_name: ' Asha ' } });
    expect(await createSupabaseDiscussionBackend(named.client, { signInHref: '#' }).getUser()).toEqual({ id: 'u1', displayName: 'Asha' });
    const none = fakeClient({ data: null, error: null }, null);
    expect(await createSupabaseDiscussionBackend(none.client, { signInHref: '#' }).getUser()).toBeNull();
  });

  it('watches one library live and stops cleanly; refuses odd ids', () => {
    const f = fakeClient({ data: null, error: null });
    const backend = createSupabaseDiscussionBackend(f.client, { signInHref: '#' });
    const stop = backend.watch('mythic-society-library', () => undefined);
    expect(f.on).toHaveBeenCalledWith('postgres_changes', expect.objectContaining({ filter: 'library_id=eq.mythic-society-library' }), expect.any(Function));
    expect(f.subscribe).toHaveBeenCalled();
    stop();
    expect(f.removeChannel).toHaveBeenCalled();
    backend.watch('bad,id=eq.x', () => undefined);
    expect(f.on).toHaveBeenCalledTimes(1);
  });
});

describe('discussion helpers', () => {
  afterEach(() => registerDiscussionBackend(null));

  it('validates comments', () => {
    expect(validateComment('   ')).toMatch(/Write something/);
    expect(validateComment('x'.repeat(2001))).toMatch(/under 2000/);
    expect(validateComment('Nice place')).toBeNull();
  });

  it('starts switched off until a backend is registered', () => {
    expect(getDiscussionBackend()).toBeNull();
  });
});
