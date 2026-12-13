import { expect, test } from '@playwright/test';

// Map tiles come from openstreetmap.org; the tests check our page, not the tiles.
test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
});

test('opens the library map from the navigation', async ({ page }) => {
  await page.goto('/');
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await page.getByRole('button', { name: 'Open menu' }).click();
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Bengaluru Libraries' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bengaluru Libraries' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Map of Bengaluru libraries' })).toBeVisible();
  await expect(page.getByText(/Showing \d+ of \d+ libraries/)).toBeVisible();
  await expect(page.locator('.leaflet-control-attribution').getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  );
});

test('draws a marker for each library with coordinates', async ({ page }) => {
  await page.goto('/#/libraries');
  const onMapHeading = page.getByRole('heading', { name: /On the map \((\d+)\)/ });
  await expect(onMapHeading).toBeVisible();
  const count = Number((await onMapHeading.textContent())?.match(/\((\d+)\)/)?.[1]);
  expect(count).toBeGreaterThan(0);
  await expect(page.locator('[data-testid="library-map"] path.leaflet-interactive')).toHaveCount(count);
});

test('filters by search and area, then clears', async ({ page }) => {
  await page.goto('/#/libraries');
  await page.getByRole('searchbox', { name: 'Search libraries' }).fill('mythic');
  await expect(page.getByRole('heading', { name: 'On the map (1)' })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Mythic Society Library/ })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search libraries' }).fill('no such library anywhere');
  await expect(page.getByText('No libraries match')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();

  await page.getByRole('combobox', { name: 'Area' }).selectOption('Cubbon Park');
  await expect(page.getByRole('link', { name: /State Central Library/ }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Mythic Society/ })).toHaveCount(0);
});

test('a library page shows sources and notes what is missing', async ({ page }) => {
  await page.goto('/#/libraries');
  await page.getByRole('link', { name: /^State Central Library/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'State Central Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Missing information' })).toBeVisible();
  await expect(page.getByText(/listed but not pinned on the map/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Deccan Herald/ })).toHaveAttribute('href', /deccanherald\.com/);
});

test('a pinned library shows its own map', async ({ page }) => {
  await page.goto('/#/libraries/mythic-society-library');
  await expect(page.getByRole('region', { name: 'Map showing The Mythic Society Library' })).toBeVisible();
  await expect(page.getByText('12.97133, 77.58695')).toBeVisible();
});

test('keeps personal notes after a reload', async ({ page }) => {
  await page.goto('/#/libraries/mythic-society-library');
  await page.getByRole('textbox', { name: 'My notes about this library' }).fill('Ask about the reading room hours.');
  await page.getByRole('button', { name: 'Save notes' }).click();
  await expect(page.getByText('Notes saved in this browser')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'My notes about this library' })).toHaveValue('Ask about the reading room hours.');
});

test('shows a not-found state for an unknown library', async ({ page }) => {
  await page.goto('/#/libraries/no-such-library');
  await expect(page.getByText('Library not found')).toBeVisible();
});
