import { toast } from 'sonner';
import { Segmented } from '@/components/common/segmented';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/data/errors';
import { setSetting } from '@/data/settings';
import type { ShelfView, ThemePreference } from '@/domain/types';
import { useSettings } from '@/hooks/use-settings';
import { useThemeStore } from '@/stores/theme-store';
import { useUiStore } from '@/stores/ui-store';

export function SettingsPage() {
  const settings = useSettings();
  const theme = useThemeStore((s) => s.preference);
  const setTheme = useThemeStore((s) => s.setPreference);
  const setShelfView = useUiStore((s) => s.setShelfView);

  async function changeTheme(value: ThemePreference) {
    setTheme(value);
    try {
      await setSetting('theme', value);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function changeDefaultView(value: ShelfView) {
    setShelfView(value);
    try {
      await setSetting('defaultView', value);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-2xl gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>System follows your device's light or dark setting.</CardDescription>
          </CardHeader>
          <CardContent>
            <Segmented
              label="Theme"
              value={theme}
              onChange={changeTheme}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Default bookshelf view</CardTitle>
            <CardDescription>How your shelves open.</CardDescription>
          </CardHeader>
          <CardContent>
            <Segmented
              label="Default bookshelf view"
              value={settings?.defaultView ?? 'grid'}
              onChange={changeDefaultView}
              options={[
                { value: 'grid', label: 'Grid' },
                { value: 'list', label: 'List' },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your data</CardTitle>
            <CardDescription>
              Your library is stored only in this browser. Export, import and storage details arrive in a later phase.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </>
  );
}
