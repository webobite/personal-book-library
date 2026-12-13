import { ImagePlus, Link2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CoverChange } from '@/data/books';
import { coverUrlSchema } from '@/domain/book.schema';
import type { CoverRef } from '@/domain/types';
import { useCoverUrl } from '@/hooks/use-books';
import { useObjectUrl } from '@/hooks/use-object-url';
import { ACCEPTED_COVER_TYPES, CoverImageError, prepareCoverImage } from '@/lib/image';

/**
 * Lets the user upload an image, paste an https link, or remove the cover.
 * Reports the intended change; nothing is saved until the form is submitted.
 */
export function CoverPicker({
  initial,
  title,
  onChange,
}: {
  initial: CoverRef | undefined;
  title: string;
  onChange: (change: CoverChange) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const savedUrl = useCoverUrl(initial);
  const [change, setChange] = useState<CoverChange>({ action: 'keep' });
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const filePreview = useObjectUrl(
    change.action === 'set' && change.cover.kind === 'file' ? change.cover.blob : undefined,
  );

  function update(next: CoverChange) {
    setChange(next);
    onChange(next);
    setError(undefined);
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const { blob, mimeType } = await prepareCoverImage(file);
      update({ action: 'set', cover: { kind: 'file', blob, mimeType } });
      setLinkOpen(false);
    } catch (e) {
      setError(e instanceof CoverImageError ? e.message : 'That image could not be used.');
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function applyLink() {
    const parsed = coverUrlSchema.safeParse(link);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Use an https:// image link.');
      return;
    }
    update({ action: 'set', cover: { kind: 'url', url: parsed.data } });
  }

  const preview =
    change.action === 'remove'
      ? undefined
      : change.action === 'set'
        ? change.cover.kind === 'url'
          ? change.cover.url
          : filePreview
        : savedUrl;

  return (
    <div className="grid gap-3">
      <div className="aspect-[2/3] w-40 overflow-hidden rounded-md bg-muted ring-1 ring-black/5 sm:w-full dark:ring-white/10">
        {preview ? (
          <img src={preview} alt={`Cover of ${title || 'this book'}`} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-xs text-muted-foreground">No cover</div>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPTED_COVER_TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-label="Upload cover image"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
          <ImagePlus aria-hidden />
          {busy ? 'Processing…' : preview ? 'Replace' : 'Upload'}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setLinkOpen((o) => !o)} aria-expanded={linkOpen}>
          <Link2 aria-hidden />
          Link
        </Button>
        {preview && (
          <Button type="button" variant="ghost" size="sm" onClick={() => update({ action: 'remove' })}>
            <Trash2 aria-hidden />
            Remove
          </Button>
        )}
      </div>
      {linkOpen && (
        <div className="flex gap-2">
          <Input
            type="url"
            inputMode="url"
            placeholder="https://…"
            aria-label="Cover image link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <Button type="button" size="sm" className="h-9" onClick={applyLink}>
            Use
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Uploaded images stay on this device. A link is loaded from that website each time.
      </p>
    </div>
  );
}
