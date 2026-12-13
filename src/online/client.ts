import type { SupabaseClient } from '@supabase/supabase-js';
import { onlineConfig } from './config';

let client: Promise<SupabaseClient> | undefined;

/**
 * The Supabase client, loaded on first use so the local-only app never downloads it.
 * Sign-in links use the PKCE flow, which returns `?code=` before the `#/route`, so it works with hash routing.
 */
export function getSupabase(): Promise<SupabaseClient> {
  if (!onlineConfig) return Promise.reject(new Error('Online mode is not set up for this site.'));
  const config = onlineConfig;
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(config.url, config.key, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'pbl-auth',
      },
    }),
  );
  return client;
}
