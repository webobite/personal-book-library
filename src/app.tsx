import { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { db, onSchemaChangedElsewhere } from '@/db/database';
import { errorMessage } from '@/data/errors';
import { getSettings } from '@/data/settings';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useApplyTheme } from '@/hooks/use-theme';
import { startOnline } from '@/online/session';
import { router } from '@/router';
import { useThemeStore } from '@/stores/theme-store';
import { useUiStore } from '@/stores/ui-store';

type BootState = { kind: 'opening' } | { kind: 'ready' } | { kind: 'failed'; message: string };

export function App() {
  useApplyTheme();
  // On phones a bottom toast covers the form's submit button, so show it at the top.
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [boot, setBoot] = useState<BootState>({ kind: 'opening' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await db.open();
        const settings = await getSettings();
        if (cancelled) return;
        useThemeStore.getState().setPreference(settings.theme);
        useUiStore.getState().initShelfView(settings.defaultView);
        setBoot({ kind: 'ready' });
        // Online mode loads its code only when this site has a Supabase project configured.
        void startOnline();
      } catch (error) {
        if (!cancelled) setBoot({ kind: 'failed', message: errorMessage(error) });
      }
    })();
    const stop = onSchemaChangedElsewhere(() => {
      toast('A newer version of Bookshelf was opened in another tab.', {
        description: 'Reload this tab to keep saving changes.',
        duration: Infinity,
        action: { label: 'Reload', onClick: () => window.location.reload() },
      });
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <>
      {boot.kind === 'ready' && <RouterProvider router={router} />}
      {boot.kind === 'failed' && (
        <ErrorState
          title="Your library can't be opened in this browser"
          description={boot.message}
          action={<Button onClick={() => window.location.reload()}>Try again</Button>}
        />
      )}
      <Toaster position={isDesktop ? 'bottom-right' : 'top-center'} mobileOffset={{ top: 64 }} />
    </>
  );
}
