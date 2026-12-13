import { useSyncExternalStore } from 'react';

/** One comment on a library page, as shown to everyone. No email or other private details. */
export interface LibraryComment {
  id: string;
  libraryId: string;
  userId: string;
  displayName: string;
  body: string;
  createdAt: string;
}

export interface DiscussionUser {
  id: string;
  displayName: string;
}

/**
 * What the library discussion needs from the online-accounts backend. The app registers one
 * implementation at start-up (see supabase-backend.ts); until then the page says discussion is off.
 */
export interface DiscussionBackend {
  /** Where the "Sign in" link goes, for example "#/account". */
  signInHref: string;
  getUser(): Promise<DiscussionUser | null>;
  onUserChange(listener: (user: DiscussionUser | null) => void): () => void;
  list(libraryId: string): Promise<LibraryComment[]>;
  post(libraryId: string, author: DiscussionUser, body: string): Promise<LibraryComment>;
  remove(commentId: string): Promise<void>;
  /** Calls back when comments on this library change, so open pages stay current. */
  watch(libraryId: string, onChange: () => void): () => void;
}

export const MAX_COMMENT_LENGTH = 2000;

let backend: DiscussionBackend | null = null;
const listeners = new Set<() => void>();

export function registerDiscussionBackend(next: DiscussionBackend | null): void {
  backend = next;
  for (const l of listeners) l();
}

export function getDiscussionBackend(): DiscussionBackend | null {
  return backend;
}

export function useDiscussionBackend(): DiscussionBackend | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => backend,
  );
}

/** Trims and checks a comment before it is sent. Returns an error message, or null when it's fine. */
export function validateComment(body: string): string | null {
  const text = body.trim();
  if (text === '') return 'Write something first.';
  if (text.length > MAX_COMMENT_LENGTH) return `Keep it under ${MAX_COMMENT_LENGTH} characters.`;
  return null;
}
