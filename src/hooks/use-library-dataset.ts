import { useEffect, useState } from 'react';
import { loadLibraryDataset } from '@/data/libraries';
import type { LibraryDataset } from '@/domain/libraries';

export type DatasetState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: LibraryDataset };

export function useLibraryDataset(): DatasetState {
  const [state, setState] = useState<DatasetState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadLibraryDataset().then(
      (data) => alive && setState({ status: 'ready', data }),
      (err: unknown) => alive && setState({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
