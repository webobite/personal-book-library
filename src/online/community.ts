import { getSupabase } from './client';
import { OnlineError, unwrap } from './errors';
import { readSnapshot, type BookSnapshot } from './snapshot';

export type MemberStatus = 'online' | 'offline' | 'disabled';

export interface CommunityPost extends BookSnapshot {
  id: string;
  note: string;
  createdAt: string;
  authorId: string;
  authorName: string;
  isMine: boolean;
}

export interface Member {
  id: string;
  displayName: string;
  status: MemberStatus;
  isAdmin: boolean;
  isMe: boolean;
  lastSeenAt: string | null;
}

export interface CommunityStats {
  members: number;
  online: number;
  offline: number;
  disabled: number;
}

interface PostRow {
  id: string;
  title: string;
  authors: string[];
  isbn: string | null;
  cover_url: string | null;
  note: string;
  created_at: string;
  author_id: string;
  author_name: string;
  is_mine: boolean;
}

export const FEED_PAGE = 30;

export async function loadFeed(before?: string): Promise<CommunityPost[]> {
  const sb = await getSupabase();
  const rows = unwrap(await sb.rpc('community_feed', { p_before: before ?? null, p_limit: FEED_PAGE })) as PostRow[];
  return (rows ?? []).flatMap((r) => {
    const book = readSnapshot({ title: r.title, authors: r.authors, isbn: r.isbn, coverUrl: r.cover_url });
    return book
      ? [{ ...book, id: r.id, note: r.note, createdAt: r.created_at, authorId: r.author_id, authorName: r.author_name, isMine: r.is_mine }]
      : [];
  });
}

export function validateRecommendation(note: string): string | null {
  const v = note.trim();
  if (!v) return 'Say a few words about why you recommend it.';
  if (v.length > 2000) return 'Keep it under 2000 characters.';
  return null;
}

export async function postRecommendation(book: BookSnapshot, note: string): Promise<void> {
  const problem = validateRecommendation(note);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  unwrap(
    await sb.from('community_posts').insert({
      title: book.title,
      authors: book.authors,
      isbn: book.isbn ?? null,
      cover_url: book.coverUrl ?? null,
      note: note.trim(),
    }),
  );
}

/** Your own post, or any post if you are an admin. */
export async function deletePost(id: string): Promise<void> {
  const sb = await getSupabase();
  const data = unwrap(await sb.from('community_posts').delete().eq('id', id).select('id'));
  if (!data?.length) throw new OnlineError('not-allowed', "You can't remove this recommendation.");
}

export async function loadStats(): Promise<CommunityStats | null> {
  const sb = await getSupabase();
  return (unwrap(await sb.rpc('community_stats')) as CommunityStats | null) ?? null;
}

interface MemberRow {
  id: string;
  display_name: string;
  status: MemberStatus;
  is_admin: boolean;
  is_me: boolean;
  last_seen_at: string | null;
}

export async function loadMembers(query = ''): Promise<Member[]> {
  const sb = await getSupabase();
  const rows = unwrap(await sb.rpc('list_members', { p_query: query.trim() || null, p_limit: 200 })) as MemberRow[];
  return (rows ?? []).map((r) => ({
    id: r.id,
    displayName: r.display_name,
    status: r.status,
    isAdmin: r.is_admin,
    isMe: r.is_me,
    lastSeenAt: r.last_seen_at,
  }));
}

export async function setMemberDisabled(userId: string, disabled: boolean): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.rpc('admin_set_disabled', { p_user: userId, p_disabled: disabled }));
}
