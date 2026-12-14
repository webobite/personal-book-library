import { CloudOff, LogOut, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Field, fieldAria } from '@/components/common/field';
import { LoadingState } from '@/components/common/states';
import { TypedConfirmDialog } from '@/components/common/typed-confirm-dialog';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatTimestamp } from '@/domain/dates';
import { onlineErrorMessage } from '@/online/errors';
import {
  deleteAccount,
  mergeLocalIntoAccount,
  replaceLocalWithAccount,
  runSync,
  saveProfile,
  sendSignInCode,
  signOut,
  validateDisplayName,
  validateEmail,
  verifySignInCode,
} from '@/online/session';
import { useSession } from '@/online/session-store';
import { ReadersCard } from './readers-card';

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function SignInCard() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const problem = validateEmail(email);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    try {
      await sendSignInCode(email);
      setSentTo(email.trim());
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    setBusy(true);
    setError(undefined);
    try {
      await verifySignInCode(sentTo, code);
      toast.success('Signed in');
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in or create an account</CardTitle>
        <CardDescription>
          Signing in keeps your library backed up and the same on every device, and lets you share recommendation lists, recommend
          books to the community and message other readers. No password: we email you a code.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!sentTo ? (
          <form className="grid gap-3 sm:max-w-sm" onSubmit={send} noValidate>
            <Field id="signin-email" label="Email" error={error}>
              <Input
                {...fieldAria('signin-email', error)}
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Email me a code'}
            </Button>
          </form>
        ) : (
          <form className="grid gap-3 sm:max-w-sm" onSubmit={verify} noValidate>
            <p className="text-sm">
              We sent a code to <strong>{sentTo}</strong>. Type it here, or open the link in the email on this device.
            </p>
            <Field id="signin-code" label="Code from the email" error={error}>
              <Input
                {...fieldAria('signin-code', error)}
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={12}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? 'Checking…' : 'Sign in'}
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void send()}>
                Send a new code
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSentTo(null);
                  setCode('');
                  setError(undefined);
                }}
              >
                Use another email
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function ProfileCard() {
  const profile = useSession((s) => s.profile);
  const [name, setName] = useState(profile?.displayName ?? '');
  const [listed, setListed] = useState(profile?.listed ?? true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (profile === undefined) return <LoadingState rows={1} />;

  async function save(e: FormEvent) {
    e.preventDefault();
    const problem = validateDisplayName(name);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    try {
      await saveProfile(name, listed);
      toast.success('Profile saved');
    } catch (err) {
      setError(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{profile ? 'Your profile' : 'Choose a display name'}</CardTitle>
        <CardDescription>
          Other readers see only this name and whether you're online. They never see your email or your library.
          {profile?.role === 'admin' && ' You are an admin.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3 sm:max-w-sm" onSubmit={save} noValidate>
          <Field id="display-name" label="Display name" error={error} hint="2 to 40 characters." required>
            <Input
              {...fieldAria('display-name', error, true)}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={listed} onChange={(e) => setListed(e.target.checked)} />
            <span>Show me in the members list, so other readers can find and message me.</span>
          </label>
          <Button type="submit" disabled={busy} className="justify-self-start">
            {busy ? 'Saving…' : 'Save profile'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SyncCard() {
  const sync = useSession((s) => s.sync);
  const [busy, setBusy] = useState(false);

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

  if (sync.status === 'needs-decision') {
    return (
      <Card className="border-primary/40">
        <CardHeader>
          <CardTitle>Add this browser's books to your account?</CardTitle>
          <CardDescription>
            This browser has {plural(sync.localBooks ?? 0, 'book')} that aren't in your account yet. Adding them backs them up and
            puts them on your other devices. Books with the same ISBN as one already in your account keep the account's copy.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void act(mergeLocalIntoAccount)}>
            Add them to my account
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void act(() => signOut(true))}>
            Not now, sign out
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (sync.status === 'other-owner') {
    return (
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>This browser holds someone else's library</CardTitle>
          <CardDescription>
            The {plural(sync.localBooks ?? 0, 'book')} here belong to another account, so they won't be mixed into yours. Remove
            them from this browser to use your own library here. They stay safe in the other account.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={busy} onClick={() => void act(replaceLocalWithAccount)}>
            Remove them and load my library
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void act(() => signOut(true))}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    );
  }

  const label =
    sync.status === 'syncing'
      ? 'Syncing…'
      : sync.status === 'offline'
        ? 'Offline. Changes are kept here and sync when you are back online.'
        : sync.status === 'error'
          ? `Sync stopped: ${sync.message ?? 'unknown problem'}`
          : sync.lastSyncedAt
            ? `Up to date. Last synced ${formatTimestamp(sync.lastSyncedAt)}.`
            : 'Waiting to sync.';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sync</CardTitle>
        <CardDescription>Your library is saved in this browser and in your account, and syncs on its own.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="flex items-center gap-2 text-sm" role="status" aria-live="polite">
          {sync.status === 'offline' ? (
            <CloudOff className="size-4" aria-hidden />
          ) : (
            <ShieldCheck className="size-4" aria-hidden />
          )}
          {label}
        </p>
        {sync.problems.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {sync.problems.slice(0, 5).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={busy || sync.status === 'syncing'}
          onClick={() => void act(runSync)}
        >
          <RefreshCw aria-hidden />
          Sync now
        </Button>
      </CardContent>
    </Card>
  );
}

function SignOutCard() {
  const [busy, setBusy] = useState(false);
  async function act(keep: boolean) {
    setBusy(true);
    try {
      await signOut(keep);
      toast.success(
        keep ? 'Signed out. Your library stays in this browser.' : 'Signed out and removed the library from this browser.',
      );
    } catch (err) {
      toast.error(onlineErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign out</CardTitle>
        <CardDescription>
          On your own device, keep the library here. On a shared or borrowed device, remove it; it stays in your account.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => void act(true)}>
          <LogOut aria-hidden />
          Sign out, keep it here
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void act(false)}>
          <LogOut aria-hidden />
          Sign out and remove it from this browser
        </Button>
      </CardContent>
    </Card>
  );
}

function DeleteAccountCard() {
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle>Delete account</CardTitle>
        <CardDescription>
          Deletes your account and everything stored with it: your synced library and covers, lists, recommendations, messages and
          profile. The copy of your library in this browser is kept as a local-only library.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TypedConfirmDialog
          trigger={
            <Button variant="outline" className="text-destructive hover:text-destructive">
              <Trash2 aria-hidden />
              Delete my account
            </Button>
          }
          title="Delete your account?"
          description={
            <span>
              This can't be undone. Shared list links stop working and your messages disappear for the people you wrote to.
            </span>
          }
          word="DELETE"
          confirmLabel="Delete my account"
          onConfirm={async () => {
            try {
              await deleteAccount();
              toast.success('Your account was deleted');
            } catch (err) {
              toast.error(onlineErrorMessage(err));
              throw err;
            }
          }}
        />
      </CardContent>
    </Card>
  );
}

export function AccountPage() {
  const phase = useSession((s) => s.phase);
  const user = useSession((s) => s.user);
  const profileKey = useSession((s) => s.profile?.id ?? (s.profile === null ? 'none' : 'loading'));

  if (phase === 'off') {
    return (
      <>
        <PageHeader title="Account" />
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Online mode isn't set up on this site</CardTitle>
            <CardDescription>
              This copy of Bookshelf runs in local-only mode: your library stays in this browser, with no account. Whoever runs
              the site can turn on accounts by connecting a Supabase project (see docs/online-mode.md).
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Account" description={user ? `Signed in as ${user.email}` : undefined} />
      <div className="grid max-w-2xl gap-4">
        {phase === 'loading' && <LoadingState rows={2} />}
        {phase === 'signed-out' && <SignInCard />}
        {phase === 'signed-in' && (
          <>
            <SyncCard />
            <ProfileCard key={profileKey} />
            <ReadersCard />
            <SignOutCard />
            <DeleteAccountCard />
          </>
        )}
      </div>
    </>
  );
}
