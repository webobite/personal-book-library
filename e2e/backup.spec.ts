import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function addBook(page: Page, title: string, author: string, pages: string) {
  await page.goto('/#/books/new');
  await page.getByLabel('Title').fill(title);
  await page.getByRole('textbox', { name: 'Author 1' }).fill(author);
  await page.getByLabel('Total pages').fill(pages);
  await page.getByLabel('Status', { exact: true }).selectOption('reading');
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('export, clear, merge back, replace, and reject a bad file', async ({ page }, testInfo) => {
  await addBook(page, 'Make It Stick', 'Peter C. Brown', '336');
  await page.getByRole('button', { name: 'Add note or quote' }).click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Retrieval beats rereading.');
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.getByText('Retrieval beats rereading.')).toBeVisible();

  // Export
  await page.goto('/#/settings');
  await expect(page.getByText('No backup yet')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^book-library-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backupPath = testInfo.outputPath('backup.json');
  await download.saveAs(backupPath);
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(backup.app).toBe('personal-book-library');
  expect(backup.data.books).toHaveLength(1);
  await expect(page.getByText(/Last backup/)).toBeVisible();

  // Clear all data
  await page.getByRole('button', { name: 'Clear all data' }).click();
  const clearDialog = page.getByRole('alertdialog');
  await expect(clearDialog.getByRole('button', { name: 'Delete everything' })).toBeDisabled();
  await clearDialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await clearDialog.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByRole('button', { name: 'Clear all data' })).toBeDisabled();
  await page.goto('/#/');
  await expect(page.getByText('Your shelf is empty')).toBeVisible();

  // Merge the backup back in
  await page.goto('/#/settings');
  await page.getByLabel('Backup file').setInputFiles(backupPath);
  const preview = page.getByRole('region', { name: 'Backup preview' });
  await expect(preview).toContainText('1 book, 1 note, 0 quotes');
  await preview.getByRole('button', { name: 'Import 1 book' }).click();
  await expect(preview).toBeHidden();
  await page.reload();
  await page.goto('/#/books');
  await page.getByRole('link', { name: 'Make It Stick' }).first().click();
  await expect(page.getByText('Retrieval beats rereading.')).toBeVisible();

  // Merging the same file again adds nothing
  await page.goto('/#/settings');
  await page.getByLabel('Backup file').setInputFiles(backupPath);
  await expect(preview).toContainText('1 book already here will be skipped');
  await expect(preview.getByRole('button', { name: 'Import 0 books' })).toBeDisabled();
  await preview.getByRole('button', { name: 'Cancel' }).click();

  // Replace drops a book that isn't in the backup
  await addBook(page, 'Atomic Habits', 'James Clear', '320');
  await page.goto('/#/settings');
  await page.getByLabel('Backup file').setInputFiles(backupPath);
  await preview.getByRole('group', { name: 'Import mode' }).getByRole('button', { name: 'Replace' }).click();
  await preview.getByRole('button', { name: 'Replace library' }).click();
  const replaceDialog = page.getByRole('alertdialog');
  await expect(replaceDialog).toContainText('Export your current library first');
  await replaceDialog.getByLabel('Type REPLACE to confirm').fill('REPLACE');
  await replaceDialog.getByRole('button', { name: 'Replace library' }).click();
  await expect(replaceDialog).toBeHidden();
  await page.goto('/#/books');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article').first()).toHaveAccessibleName('Make It Stick');

  // A file that isn't a backup
  await page.goto('/#/settings');
  await page.getByLabel('Backup file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByRole('alert').filter({ hasText: 'This is not a Personal Book Library backup.' })).toBeVisible();
});
