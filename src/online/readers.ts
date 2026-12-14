import { getSupabase } from './client';
import { OnlineError, unwrap } from './errors';

// The shelf link Readers of Bengaluru reads (supabase/migrations/20261214000300_readers_shelf.sql).
// Only titles, first authors and reading / finished / want to read go through it.

/** Missing column or function: the site's database hasn't had the shelf link migration run yet. */
function checkSetUp(result: { error: unknown }) {
  const code = (result.error as { code?: string } | null)?.code;
  if (code === '42703' || code === 'PGRST202' || code === 'PGRST204') {
    throw new OnlineError('unknown', "The shelf link isn't set up on this site's server yet.", result.error);
  }
}

/** The signed-in member's shelf link code, or null when it's off. */
export async function getShelfCode(userId: string): Promise<string | null> {
  const sb = await getSupabase();
  const result = await sb.from('profiles').select('shelf_code').eq('id', userId).maybeSingle();
  checkSetUp(result);
  const row = unwrap(result) as { shelf_code?: string | null } | null;
  return row?.shelf_code ?? null;
}

/** Turns the shelf link on (or returns the one already on). */
export async function shareShelf(): Promise<string> {
  const sb = await getSupabase();
  const result = await sb.rpc('share_shelf');
  checkSetUp(result);
  return unwrap(result) as string;
}

/** Turns the shelf link off; the city stops getting updates from it. */
export async function unshareShelf(): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.rpc('unshare_shelf'));
}
