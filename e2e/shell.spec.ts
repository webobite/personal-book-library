import { expect, test } from '@playwright/test';

async function openMenuIfMobile(page: import('@playwright/test').Page) {
  const menu = page.getByRole('button', { name: 'Open menu' });
  if (await menu.isVisible()) await menu.click();
}

test('loads the dashboard with an empty-shelf prompt', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('Your shelf is empty')).toBeVisible();
});

test('navigates between every main section', async ({ page }) => {
  await page.goto('/');
  const sections = ['My Books', 'Currently Reading', 'Want to Read', 'Completed', 'Notes', 'Settings', 'Dashboard'];
  for (const name of sections) {
    await openMenuIfMobile(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }
});

test('remembers the dark theme after a reload', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('shows a not-found page for unknown routes', async ({ page }) => {
  await page.goto('/#/no-such-page');
  await expect(page.getByText('Page not found')).toBeVisible();
});
