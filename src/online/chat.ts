import { getSupabase } from './client';
import { OnlineError, unwrap } from './errors';
import type { MemberStatus } from './community';
import { readSnapshot, type BookSnapshot } from './snapshot';

export interface Conversation {
  id: string;
  otherId: string;
  otherName: string;
  otherStatus: MemberStatus;
  lastMessageAt: string | null;
  lastMessage: string | null;
  unread: number;
  /** You blocked them. */
  blocked: boolean;
}

export interface Message {
  id: string;
  senderId: string;
  body: string;
  book: BookSnapshot | null;
  createdAt: string;
}

interface ConversationRow {
  id: string;
  other_id: string;
  other_name: string;
  other_status: MemberStatus;
  last_message_at: string | null;
  last_message: string | null;
  unread: number;
  blocked: boolean;
}

interface MessageRow {
  id: string;
  sender_id: string;
  body: string;
  book_title: string | null;
  book_authors: string[] | null;
  book_isbn: string | null;
  book_cover_url: string | null;
  created_at: string;
}

export const MESSAGE_MAX = 2000;

export async function listConversations(): Promise<Conversation[]> {
  const sb = await getSupabase();
  const rows = unwrap(await sb.rpc('my_conversations')) as ConversationRow[];
  return (rows ?? []).map((r) => ({
    id: r.id,
    otherId: r.other_id,
    otherName: r.other_name,
    otherStatus: r.other_status,
    lastMessageAt: r.last_message_at,
    lastMessage: r.last_message,
    unread: r.unread,
    blocked: r.blocked,
  }));
}

export async function startConversation(otherUserId: string): Promise<string> {
  const sb = await getSupabase();
  return unwrap(await sb.rpc('start_conversation', { p_other: otherUserId })) as string;
}

function toMessage(r: MessageRow): Message {
  const book = r.book_title ? readSnapshot({ title: r.book_title, authors: r.book_authors, isbn: r.book_isbn, coverUrl: r.book_cover_url }) : null;
  return { id: r.id, senderId: r.sender_id, body: r.body, book, createdAt: r.created_at };
}

/** The latest messages of a conversation, oldest first. With `after`, only newer ones. */
export async function loadMessages(conversationId: string, after?: string): Promise<Message[]> {
  const sb = await getSupabase();
  let query = sb
    .from('messages')
    .select('id,sender_id,body,book_title,book_authors,book_isbn,book_cover_url,created_at')
    .eq('conversation_id', conversationId);
  if (after) query = query.gt('created_at', after).order('created_at', { ascending: true }).limit(200);
  else query = query.order('created_at', { ascending: false }).limit(200);
  const rows = unwrap(await query) as MessageRow[];
  const messages = rows.map(toMessage);
  return after ? messages : messages.reverse();
}

export function validateMessage(body: string, book: BookSnapshot | null): string | null {
  if (!body.trim() && !book) return 'Write a message or pick a book.';
  if (body.length > MESSAGE_MAX) return `Keep messages under ${MESSAGE_MAX} characters.`;
  return null;
}

export async function sendMessage(conversationId: string, body: string, book: BookSnapshot | null): Promise<void> {
  const problem = validateMessage(body, book);
  if (problem) throw new OnlineError('invalid', problem);
  const sb = await getSupabase();
  const { error } = await sb.from('messages').insert({
    conversation_id: conversationId,
    body: body.trim(),
    book_title: book?.title ?? null,
    book_authors: book?.authors ?? null,
    book_isbn: book?.isbn ?? null,
    book_cover_url: book?.coverUrl ?? null,
  });
  if (error?.code === '42501') throw new OnlineError('not-allowed', "This message can't be sent. One of you may have blocked the other, or an account is disabled.");
  if (error) unwrap({ data: null, error });
}

export async function deleteMessage(id: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.from('messages').delete().eq('id', id));
}

export async function markRead(conversationId: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.rpc('mark_conversation_read', { p_conversation: conversationId }));
}

export async function blockMember(userId: string): Promise<void> {
  const sb = await getSupabase();
  const { error } = await sb.from('blocks').insert({ blocked_id: userId });
  if (error && error.code !== '23505') unwrap({ data: null, error });
}

export async function unblockMember(userId: string): Promise<void> {
  const sb = await getSupabase();
  unwrap(await sb.from('blocks').delete().eq('blocked_id', userId));
}
