import { Download, FileUp, HardDrive, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Segmented } from '@/components/common/segmented';
import { TypedConfirmDialog } from '@/components/common/typed-confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  clearLibrary,
  exportBackup,
  getStorageInfo,
  importBackup,
  markBackedUp,
  requestPersistentStorage,
  type ImportMode,
  type StorageInfo,
} from '@/data/backup';
import { clock, newId } from '@/data/clock';
import { errorMessage } from '@/data/errors';
import { getSettings } from '@/data/settings';
import { BACKUP_MAX_BYTES, backupFileName, parseBackup, planMerge, summariseBackup, type BackupFile } from '@/domain/backup';
import { formatTimestamp, todayLocal } from '@/domain/dates';
import {
  IMPORT_SOURCE_LABEL,
  planReadingImport,
  READING_CSV_MAX_BYTES,
  type ImportSkipReason,
  type ReadingImportPlan,
} from '@/domain/reading-import';
import { useAllBooks } from '@/hooks/use-books';
import { useSettings } from '@/hooks/use-settings';
import { downloadText, formatBytes } from '@/lib/download';
import { useSession } from '@/online/session-store';
import { useThemeStore } from '@/stores/theme-store';
import { useUiStore } from '@/stores/ui-store';

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

async function runExport(): Promise<boolean> {
  try {
    const backup = await exportBackup();
    downloadText(backupFileName(todayLocal()), JSON.stringify(backup, null, 2));
    await markBackedUp();
    toast.success(`Exported ${plural(backup.data.books.length, 'book')}`);
    return true;
  } catch (error) {
    toast.error(errorMessage(error));
    return false;
  }
}

function ExportCard() {
  const settings = useSettings();
  const books = useAllBooks();
  const [busy, setBusy] = useState(false);
  const last = settings?.lastBackupAt;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Back up your library</CardTitle>
        <CardDescription>
          Your books live only in this browser. Clearing site data, or a browser freeing space, can remove them. A backup
          file keeps your books, notes, quotes, reading history and cover images safe.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button
          disabled={busy || !books || books.length === 0}
          onClick={async () => {
            setBusy(true);
            await runExport();
            setBusy(false);
          }}
        >
          <Download aria-hidden />
          Export backup
        </Button>
        <span className="text-sm text-muted-foreground">
          {last ? `Last backup ${formatTimestamp(last)}` : books && books.length > 0 ? 'No backup yet' : 'Add a book to export'}
        </span>
      </CardContent>
    </Card>
  );
}

interface Pending {
  fileName: string;
  backup: BackupFile;
}

function ImportCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const books = useAllBooks();
  const [pending, setPending] = useState<Pending>();
  const [error, setError] = useState<string>();
  const [mode, setMode] = useState<ImportMode>('merge');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setPending(undefined);
    setError(undefined);
    setMode('merge');
    if (inputRef.current) inputRef.current.value = '';
  };

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    setPending(undefined);
    if (!file) return;
    if (file.size > BACKUP_MAX_BYTES) {
      setError(`That file is ${formatBytes(file.size)}, which is larger than any backup this app makes.`);
      return;
    }
    const result = parseBackup(await file.text());
    if (!result.ok) setError(result.error);
    else setPending({ fileName: file.name, backup: result.backup });
  };

  /** Returns whether the import succeeded. */
  const apply = async (): Promise<boolean> => {
    if (!pending) return false;
    setBusy(true);
    try {
      const result = await importBackup(pending.backup, mode);
      if (mode === 'replace') {
        const settings = await getSettings();
        useThemeStore.getState().setPreference(settings.theme);
        useUiStore.getState().setShelfView(settings.defaultView);
        toast.success(`Library replaced with ${plural(result.added, 'book')} from the backup`);
      } else {
        toast.success(
          `Added ${plural(result.added, 'book')}${result.skipped.length ? `, skipped ${result.skipped.length} already here` : ''}`,
        );
      }
      reset();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const summary = pending ? summariseBackup(pending.backup) : undefined;
  const plan = pending && books ? planMerge(books, pending.backup) : undefined;
  const libraryCount = books?.length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Restore from a backup</CardTitle>
        <CardDescription>Choose a backup file. You'll see what's in it before anything changes.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <input
            ref={inputRef}
            id="backup-file"
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Backup file"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button variant="outline" onClick={() => inputRef.current?.click()}>
            <FileUp aria-hidden />
            Choose backup file
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {pending && summary && (
          <section aria-label="Backup preview" className="grid gap-4 rounded-lg border bg-muted/40 p-4">
            <div className="grid gap-1 text-sm">
              <p className="font-medium">{pending.fileName}</p>
              <p className="text-muted-foreground">Made {formatTimestamp(summary.exportedAt)}</p>
              <p>
                {plural(summary.books, 'book')}, {plural(summary.notes, 'note')}, {plural(summary.quotes, 'quote')},{' '}
                {plural(summary.covers, 'cover image')}
              </p>
            </div>

            <Segmented
              label="Import mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: 'Merge' },
                { value: 'replace', label: 'Replace' },
              ]}
            />

            {mode === 'merge' ? (
              <div className="grid gap-3 text-sm">
                <p>
                  Keeps your current library and adds{' '}
                  <strong>{plural(plan?.add.length ?? 0, 'new book')}</strong>
                  {plan && plan.skipped.length > 0 ? `. ${plural(plan.skipped.length, 'book')} already here will be skipped.` : '.'}
                </p>
                {plan && plan.skipped.length > 0 && (
                  <details className="text-muted-foreground">
                    <summary className="cursor-pointer">Show skipped books</summary>
                    <ul className="mt-2 list-disc pl-5">
                      {plan.skipped.slice(0, 50).map((s, i) => (
                        <li key={i}>
                          {s.title} ({s.reason === 'same-isbn' ? 'same ISBN' : 'already in your library'})
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex gap-2">
                  <Button disabled={busy || !plan || plan.add.length === 0} onClick={() => void apply()}>
                    <Upload aria-hidden />
                    Import {plural(plan?.add.length ?? 0, 'book')}
                  </Button>
                  <Button variant="ghost" onClick={reset}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 text-sm">
                <p>
                  Deletes the {plural(libraryCount, 'book')} in this browser and puts the backup in their place. Your theme and
                  default view come from the backup too.
                </p>
                <div className="flex flex-wrap gap-2">
                  <TypedConfirmDialog
                    trigger={
                      <Button variant="destructive" disabled={busy}>
                        Replace library
                      </Button>
                    }
                    title="Replace your whole library?"
                    description={
                      <>
                        <span>
                          This deletes {plural(libraryCount, 'book')} and everything attached to them, then restores{' '}
                          {plural(summary.books, 'book')} from {pending.fileName}. It can't be undone.
                        </span>
                        {libraryCount > 0 && <span>Export your current library first if you might want it back.</span>}
                      </>
                    }
                    extra={
                      libraryCount > 0 ? (
                        <Button variant="outline" onClick={() => void runExport()}>
                          <Download aria-hidden />
                          Export current library first
                        </Button>
                      ) : undefined
                    }
                    word="REPLACE"
                    confirmLabel="Replace library"
                    onConfirm={async () => {
                      if (!(await apply())) throw new Error('Import failed');
                    }}
                  />
                  <Button variant="ghost" onClick={reset}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </CardContent>
    </Card>
  );
}

const SKIP_LABEL: Record<ImportSkipReason, string> = {
  'already-here': 'already in your library',
  'duplicate-in-file': 'listed twice in the file',
  'missing-title-or-author': 'no title or author',
};

/** Brings a Goodreads or StoryGraph library in, without notes or covers. */
function ReadingAppImportCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const books = useAllBooks();
  const [pending, setPending] = useState<{ fileName: string; plan: ReadingImportPlan }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setPending(undefined);
    setError(undefined);
    if (inputRef.current) inputRef.current.value = '';
  };

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    setPending(undefined);
    if (!file || !books) return;
    if (file.size > READING_CSV_MAX_BYTES) {
      setError(`That file is ${formatBytes(file.size)}, which is larger than a reading app export should be.`);
      return;
    }
    const result = planReadingImport(await file.text(), books, clock.now(), newId);
    if (!result.ok) setError(result.error);
    else setPending({ fileName: file.name, plan: result.plan });
  };

  const apply = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const result = await importBackup(pending.plan.backup, 'merge');
      const skipped = pending.plan.skipped.length + result.skipped.length;
      toast.success(
        `Added ${plural(result.added, 'book')} from ${IMPORT_SOURCE_LABEL[pending.plan.source]}${skipped ? `, skipped ${skipped}` : ''}`,
      );
      reset();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toAdd = pending?.plan.backup.data.books.length ?? 0;
  const skipped = pending?.plan.skipped ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Import from Goodreads or StoryGraph</CardTitle>
        <CardDescription>
          Choose the CSV file from your Goodreads or StoryGraph library export. Titles, authors, ISBNs, ratings, shelves and
          finish dates come across. Books you already have are skipped.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <input
            ref={inputRef}
            id="reading-app-file"
            type="file"
            accept="text/csv,.csv"
            className="sr-only"
            aria-label="Reading app export file"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button variant="outline" disabled={!books} onClick={() => inputRef.current?.click()}>
            <FileUp aria-hidden />
            Choose CSV file
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {pending && (
          <section aria-label="Reading app import preview" className="grid gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
            <p className="font-medium">
              {pending.fileName} ({IMPORT_SOURCE_LABEL[pending.plan.source]})
            </p>
            <p>
              Adds <strong>{plural(toAdd, 'new book')}</strong>
              {skipped.length > 0 ? `. ${plural(skipped.length, 'row')} will be skipped.` : '.'}
            </p>
            {skipped.length > 0 && (
              <details className="text-muted-foreground">
                <summary className="cursor-pointer">Show skipped rows</summary>
                <ul className="mt-2 list-disc pl-5">
                  {skipped.slice(0, 50).map((s, i) => (
                    <li key={i}>
                      {s.title} ({SKIP_LABEL[s.reason]})
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex gap-2">
              <Button disabled={busy || toAdd === 0} onClick={() => void apply()}>
                <Upload aria-hidden />
                Add {plural(toAdd, 'book')}
              </Button>
              <Button variant="ghost" onClick={reset}>
                Cancel
              </Button>
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

function StorageCard() {
  const books = useAllBooks();
  const [info, setInfo] = useState<StorageInfo>();
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let live = true;
    void getStorageInfo().then((next) => {
      if (live) setInfo(next);
    });
    return () => {
      live = false;
    };
  }, [books?.length, refresh]);

  const keep = async () => {
    const granted = await requestPersistentStorage();
    if (granted) toast.success('Your browser will keep this library unless you clear it yourself');
    else toast.info("Your browser didn't agree to this. Regular backups are the safe way to protect your library.");
    setRefresh((n) => n + 1);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Storage</CardTitle>
        <CardDescription>What this browser reports for this site.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p className="flex items-center gap-2">
          <HardDrive className="size-4 text-muted-foreground" aria-hidden />
          {info?.usage !== undefined
            ? `Using ${formatBytes(info.usage)}${info.quota ? ` of about ${formatBytes(info.quota)} available` : ''}`
            : 'Storage size not reported by this browser'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
            {info?.persisted ? 'Protected from automatic clean-up' : 'The browser may clear it when space runs low'}
          </p>
          {info && !info.persisted && (
            <Button size="sm" variant="outline" onClick={() => void keep()}>
              Ask the browser to keep it
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function DangerCard() {
  const books = useAllBooks();
  const count = books?.length ?? 0;
  const signedIn = useSession((s) => s.phase === 'signed-in');
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle>Clear all data</CardTitle>
        <CardDescription>
          Deletes every book, note, quote, reading history entry and cover image in this browser.
          {signedIn && ' You are signed in, so they are deleted from your account and your other devices too.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TypedConfirmDialog
          trigger={
            <Button variant="outline" className="text-destructive hover:text-destructive" disabled={count === 0}>
              <Trash2 aria-hidden />
              Clear all data
            </Button>
          }
          title="Delete your whole library?"
          description={
            <span>
              This deletes {plural(count, 'book')} and everything attached to them
              {signedIn ? ', here and in your account' : ''}. It can't be undone.
            </span>
          }
          extra={
            <Button variant="outline" onClick={() => void runExport()}>
              <Download aria-hidden />
              Export a backup first
            </Button>
          }
          word="DELETE"
          confirmLabel="Delete everything"
          onConfirm={async () => {
            try {
              await clearLibrary();
              toast.success('Your library was cleared');
            } catch (error) {
              toast.error(errorMessage(error));
              throw error;
            }
          }}
        />
      </CardContent>
    </Card>
  );
}

export function DataSection() {
  return (
    <>
      <ExportCard />
      <ImportCard />
      <ReadingAppImportCard />
      <StorageCard />
      <DangerCard />
    </>
  );
}
