import { create } from 'zustand';

export type AuthPhase = 'off' | 'loading' | 'signed-out' | 'signed-in';

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'offline'
  | 'error'
  /** Signed in, and this browser already has books that aren't in the account yet. */
  | 'needs-decision'
  /** This browser's library belongs to a different account. */
  | 'other-owner';

export interface Profile {
  id: string;
  displayName: string;
  role: 'member' | 'admin';
  disabled: boolean;
  listed: boolean;
}

export interface SessionState {
  phase: AuthPhase;
  user: { id: string; email: string } | null;
  /** undefined while loading, null when the person hasn't picked a display name yet. */
  profile: Profile | null | undefined;
  sync: {
    status: SyncStatus;
    lastSyncedAt?: string;
    message?: string;
    problems: string[];
    localBooks?: number;
  };
  unread: number;
}

export const initialSession: SessionState = {
  phase: 'off',
  user: null,
  profile: undefined,
  sync: { status: 'idle', problems: [] },
  unread: 0,
};

export const useSession = create<SessionState>(() => initialSession);

export function setSync(patch: Partial<SessionState['sync']>) {
  useSession.setState((s) => ({ sync: { ...s.sync, ...patch } }));
}
