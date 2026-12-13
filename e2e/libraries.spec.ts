import { expect, test } from '@playwright/test';

/** Every public OpenStreetMap search server the app may call. */
const OVERPASS = /^https:\/\/(overpass\.private\.coffee|overpass-api\.de)\/api\/interpreter/;

// Map tiles come from openstreetmap.org; the tests check our page, not the tiles.
test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  // Never reach the live OpenStreetMap search from tests; tests that need it answer it themselves.
  await page.route(OVERPASS, (route) => route.abort());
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

test('refreshes from OpenStreetMap in the app and keeps it after a reload', async ({ page }) => {
  // A small, fixed OpenStreetMap answer so the test doesn't depend on the live service.
  await page.route(OVERPASS, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'application/json',
      json: {
        elements: [
          { type: 'way', id: 9001, center: { lat: 12.93, lon: 77.62 }, tags: { amenity: 'library', name: 'Test Reading Room' } },
          { type: 'node', id: 9002, lat: 12.95, lon: 77.6, tags: { amenity: 'library' } },
        ],
      },
    }),
  );
  await page.goto('/#/libraries');
  const total = page.getByText(/Showing \d+ of (\d+) libraries/);
  await expect(total).toBeVisible();
  const before = Number((await total.textContent())?.match(/of (\d+) libraries/)?.[1]);

  await page.getByRole('button', { name: 'Refresh from OpenStreetMap' }).click();
  await expect(page.getByText(`Showing ${before + 1} of ${before + 1} libraries`)).toBeVisible();
  await expect(page.getByRole('link', { name: /Test Reading Room/ })).toBeVisible();
  await expect(page.getByText(/fetched from OpenStreetMap in this browser/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('link', { name: /Test Reading Room/ })).toBeVisible();

  await page.getByRole('link', { name: /Test Reading Room/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Test Reading Room' })).toBeVisible();
  await expect(page.getByRole('link', { name: /OpenStreetMap contributors/ })).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/way/9001',
  );
  await page.goBack();

  await page.getByRole('button', { name: 'Remove refreshed data' }).click();
  await expect(page.getByText(`Showing ${before} of ${before} libraries`)).toBeVisible();
  await expect(page.getByRole('link', { name: /Test Reading Room/ })).toHaveCount(0);
});

test('shows a readable message when OpenStreetMap is busy', async ({ page }) => {
  await page.route(OVERPASS, (route) =>
    route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'busy' }),
  );
  await page.goto('/#/libraries');
  await page.getByRole('button', { name: 'Refresh from OpenStreetMap' }).click();
  await expect(page.getByText(/OpenStreetMap's search servers are busy/)).toBeVisible();
});

const osmFixture = {
  elements: [
    { type: 'way', id: 9101, center: { lat: 12.93, lon: 77.62 }, tags: { amenity: 'library', name: 'Always Open Library', opening_hours: '24/7' } },
    { type: 'node', id: 9102, lat: 13.05, lon: 77.58, tags: { amenity: 'library', name: 'Morning Only Library', opening_hours: 'Mo-Fr 09:00-10:00' } },
  ],
};

async function addFixtureLibraries(page: import('@playwright/test').Page) {
  await page.route(OVERPASS, (route) =>
    route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', json: osmFixture }),
  );
  await page.goto('/#/libraries');
  await page.getByRole('button', { name: 'Refresh from OpenStreetMap' }).click();
  await expect(page.getByRole('link', { name: /Always Open Library/ })).toBeVisible();
}

test('open now shows only libraries whose hours say they are open, in Bengaluru time', async ({ page }) => {
  // Monday 14 Dec 2026, 12:00 in Bengaluru.
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00+05:30'));
  await addFixtureLibraries(page);
  await expect(page.getByRole('link', { name: /Always Open Library/ }).getByText('Open now')).toBeVisible();
  await expect(page.getByRole('link', { name: /Morning Only Library/ }).getByText('Closed now')).toBeVisible();

  await page.getByRole('button', { name: 'Open now' }).click();
  await expect(page.getByRole('button', { name: 'Open now' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: /Always Open Library/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Morning Only Library/ })).toHaveCount(0);
  await expect(page.getByText(/hidden because their hours aren't given in a form the app can check/)).toBeVisible();

  await page.getByRole('button', { name: 'Open now' }).click();
  await page.getByRole('link', { name: /Morning Only Library/ }).click();
  await expect(page.getByText('Closed now (Bengaluru time)')).toBeVisible();
});

test.describe('near me', () => {
  test.use({ geolocation: { latitude: 12.9301, longitude: 77.6201 }, permissions: ['geolocation'] });

  test('sorts libraries on the map by distance from the visitor', async ({ page }) => {
    await addFixtureLibraries(page);
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect(page.getByText(/Nearest first/)).toBeVisible();
    const first = page.getByRole('region', { name: /On the map/ }).getByRole('listitem').first();
    await expect(first).toContainText('Always Open Library');
    await expect(first).toContainText(/\d+ m away/);
    await expect(page.locator('.library-map-you')).toHaveCount(1);

    await page.getByRole('button', { name: 'Near me' }).click();
    await expect(page.getByText(/Nearest first/)).toHaveCount(0);
    await expect(page.locator('.library-map-you')).toHaveCount(0);
  });
});

test('marks a library as favourite and visited, and filters by it', async ({ page }) => {
  await page.goto('/#/libraries/state-central-library');
  await page.getByRole('button', { name: 'Favourite' }).click();
  await expect(page.getByRole('button', { name: 'Favourite' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Visited' }).click();
  await expect(page.getByText(/Marked visited on/)).toBeVisible();

  await page.goto('/#/libraries');
  await page.getByRole('combobox', { name: 'My libraries' }).selectOption('favourites');
  await expect(page.getByText(/Showing 1 of \d+ libraries/)).toBeVisible();
  await expect(page.getByRole('link', { name: /State Central Library/ })).toBeVisible();
  await page.getByRole('combobox', { name: 'My libraries' }).selectOption('not-visited');
  await expect(page.getByRole('link', { name: /State Central Library/ })).toHaveCount(0);

  await page.reload();
  await page.getByRole('combobox', { name: 'My libraries' }).selectOption('visited');
  await expect(page.getByRole('link', { name: /State Central Library/ })).toBeVisible();
});

test('links to a ready-filled correction form on GitHub', async ({ page }) => {
  await page.goto('/#/libraries/state-central-library');
  const link = page.getByRole('link', { name: 'Suggest a correction' });
  await expect(link).toHaveAttribute('href', /^https:\/\/github\.com\/webobite\/personal-book-library\/issues\/new\?template=library-correction\.yml/);
  await expect(link).toHaveAttribute('target', '_blank');
});

test('library pages explain that discussion opens once online accounts are on', async ({ page }) => {
  await page.goto('/#/libraries/mythic-society-library');
  await expect(page.getByRole('heading', { name: 'Discussion' })).toBeVisible();
  await expect(page.getByText(/Discussion opens once online accounts are switched on/)).toBeVisible();
});
