import { useState } from 'react';
import { toast } from 'sonner';
import { Segmented } from '@/components/common/segmented';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/data/errors';
import { setSetting } from '@/data/settings';
import { MAX_READING_GOAL } from '@/domain/dashboard';
import type { ShelfView, ThemePreference } from '@/domain/types';
import { useSettings } from '@/hooks/use-settings';
import { useThemeStore } from '@/stores/theme-store';
import { useUiStore } from '@/stores/ui-store';
import { DataSection } from './data-section';

/** A yearly target shown on the dashboard. Empty or 0 turns it off. */
function ReadingGoalCard({ current }: { current: number }) {
  const [value, setValue] = useState(current > 0 ? String(current) : '');
  const [saving, setSaving] = useState(false);
  const trimmed = value.trim();
  const next = trimmed === '' ? 0 : Number(trimmed);
  const valid = Number.isInteger(next) && next >= 0 && next <= MAX_READING_GOAL;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      await setSetting('readingGoal', next);
      toast.success(next === 0 ? 'Reading goal turned off' : `Goal set: ${next} book${next === 1 ? '' : 's'} this year`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Yearly reading goal</CardTitle>
        <CardDescription>How many books you'd like to finish this year. The dashboard shows how you're doing. Leave it empty for no goal.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void save(e)} className="flex flex-wrap items-center gap-3">
          <label htmlFor="reading-goal" className="sr-only">
            Books to finish this year
          </label>
          <Input
            id="reading-goal"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_READING_GOAL}
            step={1}
            placeholder="No goal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={!valid}
            className="w-32"
          />
          <Button type="submit" variant="outline" disabled={!valid || saving || next === current}>
            Save goal
          </Button>
          {!valid && <span className="text-sm text-destructive">Use a whole number up to {MAX_READING_GOAL}.</span>}
        </form>
      </CardContent>
    </Card>
  );
}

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
                { value: 'spines', label: 'Spines' },
              ]}
            />
          </CardContent>
        </Card>
        {settings && <ReadingGoalCard key={settings.readingGoal} current={settings.readingGoal} />}
        <DataSection />
      </div>
    </>
  );
}
