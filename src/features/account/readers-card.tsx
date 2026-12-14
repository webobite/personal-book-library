import { Copy, ExternalLink, Link2Off, MapPinned } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { READERS_URL, readersShelfLink } from '@/lib/readers';
import { onlineErrorMessage } from '@/online/errors';
import { getShelfCode, shareShelf, unshareShelf } from '@/online/readers';
import { useSession } from '@/online/session-store';

/**
 * Connects this account's shelf to Readers of Bengaluru: one link, opened there while signed in,
 * keeps the city profile's shelf in step with this library.
 */
export function ReadersCard() {
  const userId = useSession((s) => s.user?.id);
  const hasProfile = useSession((s) => !!s.profile);
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    getShelfCode(userId)
      .then((c) => live && setCode(c))
      .catch(() => live && setCode(null));
    return () => {
      live = false;
    };
  }, [userId]);

  if (!hasProfile) return null;
  if (code === undefined) return <LoadingState rows={1} />;

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const link = code ? readersShelfLink(code) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPinned className="size-4" aria-hidden /> Readers of Bengaluru
        </CardTitle>
        <CardDescription>
          Show your shelf on your profile in{' '}
          <a className="underline underline-offset-2" href={READERS_URL} target="_blank" rel="noreferrer">
            Readers of Bengaluru
          </a>
          , the walkable city of readers. It updates by itself whenever you open the city. Only titles, first authors and
          whether you're reading, have finished or want to read go there. Notes, ratings, progress and dates stay here.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {link ? (
          <>
            <p className="text-sm">
              Open this link and sign in to the city once. After that, your city shelf follows this library.
            </p>
            <Input readOnly value={link} aria-label="Shelf link for Readers of Bengaluru" onFocus={(e) => e.currentTarget.select()} />
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={link} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden /> Connect in Readers of Bengaluru
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    toast.success('Link copied');
                  } catch {
                    toast.error("Couldn't copy. Select the link and copy it yourself.");
                  }
                }}
              >
                <Copy aria-hidden /> Copy link
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await unshareShelf();
                    setCode(null);
                    toast.success('Shelf link turned off. The city stops getting updates from it.');
                  })
                }
              >
                <Link2Off aria-hidden /> Turn off
              </Button>
            </div>
          </>
        ) : (
          <Button
            className="justify-self-start"
            disabled={busy}
            onClick={() =>
              act(async () => {
                setCode(await shareShelf());
              })
            }
          >
            {busy ? 'Turning on…' : 'Show my shelf in the city'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
