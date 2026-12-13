/**
 * Online mode is off unless the site is built with a Supabase project's address and public key:
 *   VITE_SUPABASE_URL=https://<project>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<anon or publishable key>
 * Both are safe to publish; the database's row level security is what protects people's data.
 * Without them the app is the same local-only library as before.
 */
export interface OnlineConfig {
  url: string;
  key: string;
}

export function readOnlineConfig(env: Record<string, string | undefined>): OnlineConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = (env.VITE_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim();
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') return null;
    return { url: parsed.origin, key };
  } catch {
    return null;
  }
}

export const onlineConfig: OnlineConfig | null = readOnlineConfig(import.meta.env as Record<string, string | undefined>);

export const isOnlineConfigured = onlineConfig !== null;
