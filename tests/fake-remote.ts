import {
  SyncConflictError,
  type PullAfter,
  type PullPage,
  type PushRecord,
  type RemoteRecord,
  type SyncRemote,
} from '@/online/sync-engine';

/**
 * An in-memory account that behaves like the Supabase `records` table: newer changes win,
 * deletes keep an empty marker, one ISBN per library, and pulls come back oldest first in pages.
 */
export class FakeAccount {
  records = new Map<string, RemoteRecord>();
  covers = new Map<string, Blob>();
  private tick = 0;
  pageSize = 3;
  pushCalls = 0;
  failNextPush = false;

  private serverTime(): string {
    this.tick += 1;
    return new Date(Date.UTC(2030, 0, 1) + this.tick * 1000).toISOString();
  }

  device(): SyncRemote {
    return {
      pull: async (since, after) => this.pull(since, after),
      push: async (records) => this.push(records),
      uploadCover: async (id: string, blob: Blob) => {
        this.covers.set(id, blob);
      },
      downloadCover: async (id: string) => this.covers.get(id),
    };
  }

  private pull(since: string | undefined, after?: PullAfter): PullPage {
    const sorted = [...this.records.values()]
      .filter((r) => !since || r.updatedAt > since)
      .sort((a, b) => (a.updatedAt === b.updatedAt ? a.id.localeCompare(b.id) : a.updatedAt.localeCompare(b.updatedAt)));
    const start = after ? sorted.findIndex((r) => r.updatedAt === after.updatedAt && r.id === after.id) + 1 : 0;
    const records = sorted.slice(start, start + this.pageSize).map((r) => structuredClone(r));
    const last = records.at(-1);
    const more = start + this.pageSize < sorted.length;
    return { records, next: more && last ? { updatedAt: last.updatedAt, collection: last.collection, id: last.id } : undefined };
  }

  private push(records: PushRecord[]): void {
    this.pushCalls += 1;
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new Error('network down');
    }
    // Checked as one statement: any broken rule fails the whole batch.
    const next = new Map(this.records);
    for (const r of records) {
      const key = `${r.collection}:${r.id}`;
      const existing = next.get(key);
      if (existing && r.clientUpdatedAt < existing.clientUpdatedAt) continue;
      next.set(key, { ...structuredClone(r), data: r.deleted ? {} : structuredClone(r.data), updatedAt: this.serverTime() });
    }
    const isbns = new Set<string>();
    for (const r of next.values()) {
      if (r.collection !== 'books' || r.deleted || typeof r.data.isbn !== 'string') continue;
      if (isbns.has(r.data.isbn)) throw new SyncConflictError('another book in your account has this ISBN.');
      isbns.add(r.data.isbn);
    }
    this.records = next;
  }

  live(collection: string): RemoteRecord[] {
    return [...this.records.values()].filter((r) => r.collection === collection && !r.deleted);
  }
}
