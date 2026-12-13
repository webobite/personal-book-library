import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Fails on serious or critical WCAG 2.1 A/AA problems. */
async function expectNoSeriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}

async function seed(page: Page) {
  await page.goto('/#/books/new');
  await page.getByLabel('Title').fill('Make It Stick');
  await page.getByRole('textbox', { name: 'Author 1' }).fill('Peter C. Brown');
  await page.getByLabel('Total pages').fill('336');
  await page.getByLabel('Status', { exact: true }).selectOption('reading');
  await page.getByLabel('Genre').fill('Psychology');
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Make It Stick' })).toBeVisible();
  await page.getByRole('button', { name: 'Add note or quote' }).click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Retrieval beats rereading.');
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.getByText('Retrieval beats rereading.')).toBeVisible();
}

for (const theme of ['light', 'dark'] as const) {
  test(`main screens have no serious accessibility problems (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    await expectNoSeriousViolations(page);
    await seed(page);
    await expectNoSeriousViolations(page);

    for (const path of ['/#/', '/#/books', '/#/reading', '/#/notes', '/#/settings', '/#/books/new']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoSeriousViolations(page);
    }

    await page.goto('/#/books');
    await page.getByRole('button', { name: 'List view' }).click();
    await page.getByRole('button', { name: 'Filters' }).click();
    await expectNoSeriousViolations(page);
  });
}

test('the main screens fit a phone screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page);
  for (const path of ['/#/', '/#/books', '/#/notes', '/#/settings', '/#/books/new']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});
