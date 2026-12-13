// Supabase implementation of the library discussion. Table and security rules:
// supabase/migrations/20261214000100_library_comments.sql.
import type { DiscussionBackend, DiscussionUser, LibraryComment } from './backend';

type Result<T> = { data: T | null; error: { message: string } | null };

/** The parts of a query builder this file uses. A real SupabaseClient fits this shape. */
export interface QueryLike<T> extends PromiseLike<Result<T>> {
  select(columns: string): QueryLike<T>;
  eq(column: string, value: string): QueryLike<T>;
  order(column: string, options: { ascending: boolean }): QueryLike<T>;
  limit(count: number): QueryLike<T>;
  single(): QueryLike<T>;
}

interface AuthUserLike {
  id: string;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseLike {
  auth: {
    getUser(): PromiseLike<{ data: { user: AuthUserLike | null } }>;
    onAuthStateChange(cb: (event: string, session: { user: AuthUserLike } | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
  };
  from(table: string): {
    select(columns: string): QueryLike<unknown>;
    insert(row: Record<string, unknown>): QueryLike<unknown>;
    delete(): QueryLike<unknown>;
  };
  channel(name: string): {
    on(
      type: 'postgres_changes',
      filter: { event: '*'; schema: string; table: string; filter?: string },
      cb: () => void,
    ): { subscribe(): unknown };
  };
  removeChannel(channel: unknown): unknown;
}

const COLUMNS = 'id, library_id, user_id, display_name, body, created_at';
const TABLE = 'library_comments';

interface Row {
  id: string;
  library_id: string;
  user_id: string;
  display_name: string;
  body: string;
  created_at: string;
}

function toComment(r: Row): LibraryComment {
  return {
    id: r.id,
    libraryId: r.library_id,
    userId: r.user_id,
    displayName: r.display_name,
    body: r.body,
    createdAt: r.created_at,
  };
}

function fail(error: { message: string } | null, fallback: string): never {
  // Database messages can name tables and columns; show people a plain one instead, except
  // for the rate-limit message, which is written for them.
  if (error?.message.startsWith('Too many comments')) throw new Error(error.message);
  throw new Error(fallback);
}

export interface SupabaseDiscussionOptions {
  signInHref: string;
  /**
   * How a signed-in user is named on comments. Never an email address, so nobody's
   * address is shown to others. Defaults to the user's display_name metadata.
   */
  displayName?: (user: AuthUserLike) => string | null | undefined;
}

export function createSupabaseDiscussionBackend(client: SupabaseLike, options: SupabaseDiscussionOptions): DiscussionBackend {
  const nameOf = (u: AuthUserLike): DiscussionUser => {
    const fromOption = options.displayName?.(u);
    const fromMeta = u.user_metadata?.display_name ?? u.user_metadata?.full_name;
    const raw = (fromOption ?? (typeof fromMeta === 'string' ? fromMeta : '')).trim();
    // Never fall back to an email; "Reader" keeps people anonymous until they pick a name.
    const safe = raw.includes('@') ? '' : raw;
    return { id: u.id, displayName: (safe || 'Reader').slice(0, 80) };
  };

  return {
    signInHref: options.signInHref,
    async getUser() {
      const { data } = await client.auth.getUser();
      return data.user ? nameOf(data.user) : null;
    },
    onUserChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(session?.user ? nameOf(session.user) : null));
      return () => data.subscription.unsubscribe();
    },
    async list(libraryId) {
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq('library_id', libraryId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error || !Array.isArray(data)) fail(error, "Couldn't load the discussion. Try again later.");
      return (data as Row[]).map(toComment);
    },
    async post(libraryId, author, body) {
      const { data, error } = await client
        .from(TABLE)
        .insert({ library_id: libraryId, display_name: author.displayName, body: body.trim() })
        .select(COLUMNS)
        .single();
      if (error || !data) fail(error, "Couldn't post your comment. Try again.");
      return toComment(data as Row);
    },
    async remove(commentId) {
      const { error } = await client.from(TABLE).delete().eq('id', commentId);
      if (error) fail(error, "Couldn't delete the comment. Try again.");
    },
    watch(libraryId, onChange) {
      // Library ids are our own slugs (letters, digits and dashes), safe inside the filter.
      if (!/^[a-z0-9-]+$/i.test(libraryId)) return () => undefined;
      const channel = client
        .channel(`library-comments:${libraryId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `library_id=eq.${libraryId}` }, onChange);
      channel.subscribe();
      return () => void client.removeChannel(channel);
    },
  };
}
