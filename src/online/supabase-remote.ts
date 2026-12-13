import type { SupabaseClient } from '@supabase/supabase-js';
import type { CoverMimeType, SyncCollection } from '@/domain/types';
import { OnlineError, toOnlineError } from './errors';
import { SyncConflictError, type PullAfter, type PushRecord, type RemoteRecord, type SyncRemote } from './sync-engine';

const PAGE_SIZE = 500;
const MAX_COVER_BYTES = 2 * 1024 * 1024;
const COVER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface RecordRow {
  collection: SyncCollection;
  id: string;
  data: Record<string, unknown>;
  client_updated_at: string;
  deleted: boolean;
  updated_at: string;
}

/** Quotes a value for a PostgREST `or=` filter, where commas, dots and brackets have meaning. */
function q(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function toRecord(row: RecordRow): RemoteRecord {
  return {
    collection: row.collection,
    id: row.id,
    data: row.data ?? {},
    clientUpdatedAt: new Date(row.client_updated_at).toISOString(),
    deleted: row.deleted,
    updatedAt: row.updated_at,
  };
}

/** The account's `records` table and private `covers` bucket, for one signed-in person. */
export function supabaseRemote(sb: SupabaseClient, userId: string): SyncRemote {
  const coverPath = (coverId: string) => `${userId}/${coverId}`;
  return {
    async pull(since, after?: PullAfter) {
      let query = sb
        .from('records')
        .select('collection,id,data,client_updated_at,deleted,updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: true })
        .order('collection', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE_SIZE);
      if (after) {
        const t = q(after.updatedAt);
        query = query.or(
          `updated_at.gt.${t},and(updated_at.eq.${t},collection.gt.${q(after.collection)}),and(updated_at.eq.${t},collection.eq.${q(after.collection)},id.gt.${q(after.id)})`,
        );
      } else if (since) {
        query = query.gt('updated_at', since);
      }
      const { data, error } = await query;
      if (error) throw toOnlineError(error);
      const rows = (data ?? []) as RecordRow[];
      const last = rows.at(-1);
      return {
        records: rows.map(toRecord),
        next: rows.length === PAGE_SIZE && last ? { updatedAt: last.updated_at, collection: last.collection, id: last.id } : undefined,
      };
    },

    async push(records: PushRecord[]) {
      const rows = records.map((r) => ({
        user_id: userId,
        collection: r.collection,
        id: r.id,
        data: r.deleted ? {} : r.data,
        client_updated_at: r.clientUpdatedAt,
        deleted: r.deleted,
      }));
      const { error } = await sb.from('records').upsert(rows, { onConflict: 'user_id,collection,id' });
      if (!error) return;
      if (error.code === '23505') throw new SyncConflictError('another book in your account already has this ISBN.');
      if (error.code === '23514') throw new SyncConflictError('it is too large or has something the account does not accept.');
      throw toOnlineError(error);
    },

    async uploadCover(coverId: string, blob: Blob, mimeType: CoverMimeType) {
      if (blob.size > MAX_COVER_BYTES) return; // too large for the account; it stays in this browser
      const { error } = await sb.storage.from('covers').upload(coverPath(coverId), blob, { contentType: mimeType, upsert: true });
      if (error) throw toOnlineError(error);
    },

    async downloadCover(coverId: string) {
      const { data, error } = await sb.storage.from('covers').download(coverPath(coverId));
      if (error || !data) return undefined;
      if (data.size > MAX_COVER_BYTES || !COVER_TYPES.has(data.type)) return undefined;
      return data;
    },
  };
}

/** Removes every cover image the person stored, before their account is deleted. */
export async function deleteAllCovers(sb: SupabaseClient, userId: string): Promise<void> {
  for (;;) {
    const { data, error } = await sb.storage.from('covers').list(userId, { limit: 100 });
    if (error) throw toOnlineError(error);
    if (!data?.length) return;
    const { error: removeError } = await sb.storage.from('covers').remove(data.map((f) => `${userId}/${f.name}`));
    if (removeError) throw toOnlineError(removeError);
    if (data.length < 100) return;
  }
}

export { OnlineError };
