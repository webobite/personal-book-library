import { expect, test, type Page } from '@playwright/test';

async function addPhysicalBook(page: Page, title: string, author: string, pages: string, extra?: { isbn?: string }) {
  await page.goto('/#/books/new');
  await page.getByLabel('Title').fill(title);
  await page.getByRole('textbox', { name: 'Author 1' }).fill(author);
  await page.getByLabel('Total pages').fill(pages);
  if (extra?.isbn) await page.getByLabel('ISBN').fill(extra.isbn);
  await page.getByRole('button', { name: 'Add book' }).click();
}

test('add, update progress, complete, edit and delete a book', async ({ page }) => {
  await addPhysicalBook(page, 'Make It Stick', 'Peter C. Brown', '336');

  await expect(page.getByRole('heading', { level: 1, name: 'Make It Stick' })).toBeVisible();
  await expect(page.getByText('0 of 336 pages')).toBeVisible();

  await page.getByLabel('Reading status').selectOption('reading');
  await expect(page.getByText(/Want to Read → Currently Reading/)).toBeVisible();

  await page.getByLabel('Current page').fill('84');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('84 of 336 pages')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');

  await page.getByLabel('Current page').fill('400');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'past the last page' })).toBeVisible();

  await page.getByRole('button', { name: 'Mark completed' }).click();
  await expect(page.getByText('336 of 336 pages')).toBeVisible();
  await expect(page.getByText('100%')).toBeVisible();

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Add another author' }).click();
  await page.getByRole('textbox', { name: 'Author 2' }).fill('Henry L. Roediger III');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Peter C. Brown, Henry L. Roediger III')).toBeVisible();
  // Wait for the save to finish writing before reloading.
  await expect(page.getByText('Changes saved')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Make It Stick' })).toBeVisible();
  await expect(page.getByText('336 of 336 pages')).toBeVisible();

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete book' }).click();
  await expect(page).toHaveURL(/#\/books$/);
});

test('shows validation messages and blocks a duplicate ISBN', async ({ page }) => {
  await page.goto('/#/books/new');
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByText('Add a title.')).toBeVisible();
  await expect(page.getByText('Add at least one author.')).toBeVisible();
  await expect(page.getByText('Add the total number of pages.')).toBeVisible();

  await addPhysicalBook(page, 'First copy', 'Author', '100', { isbn: '0-306-40615-2' });
  await expect(page.getByRole('heading', { level: 1, name: 'First copy' })).toBeVisible();

  await addPhysicalBook(page, 'Second copy', 'Author', '100', { isbn: '978-0-306-40615-7' });
  await expect(page.getByText('Another book in your library already has this ISBN.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'First copy' })).toBeVisible();
});

test('tracks an audiobook in hours and minutes', async ({ page }) => {
  await page.goto('/#/books/new');
  await page.getByLabel('Title').fill('Sapiens');
  await page.getByRole('textbox', { name: 'Author 1' }).fill('Yuval Noah Harari');
  await page.getByLabel('Format').selectOption('audiobook');
  await page.getByLabel('Hours', { exact: true }).fill('10');
  await page.getByLabel('Minutes', { exact: true }).fill('0');
  await page.getByLabel('Status').selectOption('reading');
  await page.getByRole('button', { name: 'Add book' }).click();

  await expect(page.getByText('0m of 10h 00m')).toBeVisible();
  await page.getByLabel('Hours').fill('2');
  await page.getByLabel('Minutes').fill('30');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('2h 30m of 10h 00m')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
});
