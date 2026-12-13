import { expect, test } from '@playwright/test';

// The test build has no Supabase project configured, so the app must behave exactly as the
// local-only library: no online menu, and online pages explain that they aren't available.

test('a local-only site shows no online menu', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Online' })).toHaveCount(0);
});

test('online pages explain that this site runs in local-only mode', async ({ page }) => {
  await page.goto('/#/account');
  await expect(page.getByText("Online mode isn't set up on this site")).toBeVisible();
  await page.goto('/#/community');
  await expect(page.getByText("Online mode isn't set up on this site")).toBeVisible();
  await page.goto('/#/shared/0123456789abcdef0123456789abcdef');
  await expect(page.getByText("Shared lists aren't available on this site")).toBeVisible();
});

test('the content security policy blocks nothing the app needs', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/content security policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("object-src 'none'");
  for (const path of ['/#/books', '/#/notes', '/#/settings', '/#/books/new']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(violations).toEqual([]);
});
