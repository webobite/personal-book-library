import { useEffect, useState } from 'react';

/**
 * Turns a Blob into an object URL for <img src>, and revokes it when the blob
 * changes or the component unmounts, so image memory is released.
 */
export function useObjectUrl(blob: Blob | null | undefined): string | undefined {
  const [entry, setEntry] = useState<{ blob: Blob; url: string }>();

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    // Syncing with an external resource (the browser's object URL registry) is what effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEntry({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return blob && entry?.blob === blob ? entry.url : undefined;
}
