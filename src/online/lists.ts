import { getSupabase } from './client';
import { OnlineError, unwrap } from './errors';
import { readSnapshot, type BookSnapshot } from './snapshot';

export interface ReadingList {
  id: string;
  title: string;
  description: string;
  shareSlug: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReadingListItem extends BookSnapshot {
  id: string;
  position: number;
  note: string;
}

export interface SharedList {
  title: string;
  description: string;
  ownerName: string;
  updatedAt: string;
  items: (BookSnapshot & { note: string })[];
}

interface ListRow {
  id: string;
  title: string;
  description: string;
  share_slug: string | null;
  created_at: string;
  updated_at: string;
}

interface ItemRow {
  id: string;
  position: number;
  title: string;
  authors: string[];
  isbn: string | null;
  cover_url: string | null;
  note: string;
}

const LIST_COLUMNS = 'id,title,description,share_slug,created_at,updated_at';
const ITEM_COLUMNS = 'id,position,title,authors,isbn,cover_url,note';

function toList(r: ListRow): ReadingList {
  return { id: r.id, title: r.title, description: r.description, shareSlug: r.share_slug, createdAt: r.created_at, updatedAt: r.updated_at };
}

function toItem(r: ItemRow): ReadingListItem | null {
  const book = readSnapshot({ title: r.title, authors: r.authors, isbn: r.isbn, coverUrl: r.cover_url });
  return book ? { ...book, id: r.id, position: r.position, note: r.note } : null;
}

export function validateListTitle(title: string): string | null {
  const v = title.trim();
  if (!v) return 'Give the list a name.';
  if (v.length > 120) return 'Keep the name under 120 characters.';
  return null;
}

export async function listMyLists(): Promise<ReadingList[]> {
  const sb = await getSupabase();
  const data = unwrap(await sb.from('reading_lists').select(LIST_COLUMNS).order('updated_at', { ascending: false }));
  return (data as ListRow[]).map(toList);
}

export async function getMyList(id: string): Promise<{ list: ReadingList; items: ReadingListItem[] } | null> {
  const sb = await getSupabase();
  const list = unwrap(await sb.from('reading_lists').select(LIST_COLUMNS).eq('id', id).maybeSingle());
  if (!list) return null;
  const items = unwrap(
    await sb.from('reading_list_items').select(ITEM_COLUMNS).eq('list_id', id).order('position').order('created_at'),
  );
  return { list: toList(list as ListRow), items: (items as ItemRow[]).map(toItem).filter((i): i is ReadingListItem => i !== null) };
}

export async function createList(title: string, description: string): Promise<ReadingList> {
  const problem = validateListTitle(title);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  const data = unwrap(
    await sb.from('reading_lists').insert({ title: title.trim(), description: description.trim().slice(0, 2000) }).select(LIST_COLUMNS).single(),
  );
  return toList(data as ListRow);
}

export async function updateList(id: string, title: string, description: string): Promise<void> {
  const problem = validateListTitle(title);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  unwrap(await sb.from('reading_lists').update({ title: title.trim(), description: description.trim().slice(0, 2000) }).eq('id', id));
}

export async function deleteList(id: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.from('reading_lists').delete().eq('id', id));
}

export async function addListItems(listId: string, books: BookSnapshot[], startPosition: number): Promise<void> {
  if (!books.length) return;
  const sb = await getSupabase();
  unwrap(
    await sb.from('reading_list_items').insert(
      books.map((b, i) => ({
        list_id: listId,
        position: startPosition + i,
        title: b.title,
        authors: b.authors,
        isbn: b.isbn ?? null,
        cover_url: b.coverUrl ?? null,
        note: '',
      })),
    ),
  );
}

export async function updateListItemNote(itemId: string, note: string): Promise<void> {
  if (note.length > 1000) throw new OnlineError('invalid', 'Keep the note under 1000 characters.');
  const sb = await getSupabase();
  unwrap(await sb.from('reading_list_items').update({ note: note.trim() }).eq('id', itemId));
}

/** Saves a new order: each item's position becomes its index. */
export async function reorderListItems(itemIds: string[]): Promise<void> {
  const sb = await getSupabase();
  await Promise.all(itemIds.map(async (id, position) => unwrap(await sb.from('reading_list_items').update({ position }).eq('id', id))));
}

export async function removeListItem(itemId: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.from('reading_list_items').delete().eq('id', itemId));
}

export async function shareList(id: string): Promise<string> {
  const sb = await getSupabase();
  return unwrap(await sb.rpc('share_list', { p_list_id: id })) as string;
}

export async function unshareList(id: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.rpc('unshare_list', { p_list_id: id }));
}

export function shareLink(slug: string): string {
  return `${window.location.origin}${window.location.pathname}#/shared/${slug}`;
}

export function isShareSlug(value: string | undefined): value is string {
  return !!value && /^[0-9a-f]{32}$/.test(value);
}

/** Opens a shared list. Works without signing in. */
export async function getSharedList(slug: string): Promise<SharedList | null> {
  if (!isShareSlug(slug)) return null;
  const sb = await getSupabase();
  const data = unwrap(await sb.rpc('get_shared_list', { p_slug: slug })) as {
    title: string;
    description: string;
    ownerName: string;
    updatedAt: string;
    items: { title: string; authors: string[]; isbn: string | null; coverUrl: string | null; note: string }[];
  } | null;
  if (!data) return null;
  return {
    title: String(data.title),
    description: String(data.description ?? ''),
    ownerName: String(data.ownerName ?? 'A reader'),
    updatedAt: String(data.updatedAt),
    items: (data.items ?? []).flatMap((i) => {
      const book = readSnapshot(i);
      return book ? [{ ...book, note: String(i.note ?? '') }] : [];
    }),
  };
}
