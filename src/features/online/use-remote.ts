import { useCallback, useEffect, useRef, useState } from 'react';
import { onlineErrorMessage } from '@/online/errors';

export interface Remote<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  reload: () => Promise<void>;
}

interface Loaded<T> {
  key: string;
  data?: T;
  error?: string;
}

/**
 * Loads data from the online service. `deps` decide when to load again; `pollMs` reloads
 * quietly on a timer while the tab is visible. Answers from an earlier load are ignored.
 */
export function useRemote<T>(load: () => Promise<T>, deps: unknown[], pollMs?: number): Remote<T> {
  const key = JSON.stringify(deps);
  const [state, setState] = useState<Loaded<T> | null>(null);
  const loadRef = useRef(load);
  const run = useRef(0);

  useEffect(() => {
    loadRef.current = load;
  });

  const reloadFor = useCallback(async (forKey: string) => {
    const id = ++run.current;
    try {
      const data = await loadRef.current();
      if (id === run.current) setState({ key: forKey, data });
    } catch (err) {
      if (id === run.current)
        setState((prev) => ({
          key: forKey,
          data: prev?.key === forKey ? prev.data : undefined,
          error: onlineErrorMessage(err),
        }));
    }
  }, []);

  useEffect(() => {
    void reloadFor(key);
    if (!pollMs) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reloadFor(key);
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [key, pollMs, reloadFor]);

  const current = state?.key === key ? state : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: current === null,
    reload: useCallback(() => reloadFor(key), [reloadFor, key]),
  };
}
