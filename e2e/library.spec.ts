import { expect, test, type Page } from '@playwright/test';

async function addBook(
  page: Page,
  book: { title: string; author: string; pages: string; status?: string; genre?: string; format?: 'physical' | 'ebook' },
) {
  await page.goto('/#/books/new');
  await page.getByLabel('Title').fill(book.title);
  await page.getByRole('textbox', { name: 'Author 1' }).fill(book.author);
  if (book.format) await page.getByLabel('Format').selectOption(book.format);
  await page.getByLabel('Total pages').fill(book.pages);
  if (book.status) await page.getByLabel('Status', { exact: true }).selectOption(book.status);
  if (book.genre) await page.getByLabel('Genre').fill(book.genre);
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByRole('heading', { level: 1, name: book.title })).toBeVisible();
}

test('dashboard, shelf search, filters, sorting, views and quick status change', async ({ page }) => {
  await addBook(page, { title: 'Make It Stick', author: 'Peter C. Brown', pages: '336', status: 'reading', genre: 'Psychology' });
  await addBook(page, { title: 'Atomic Habits', author: 'James Clear', pages: '320', status: 'want_to_read', genre: 'Self-help', format: 'ebook' });
  await addBook(page, { title: 'Thinking, Fast and Slow', author: 'Daniel Kahneman', pages: '499', status: 'completed', genre: 'Psychology' });

  await page.goto('/#/');
  const stats = page.getByRole('region', { name: 'Library stats' });
  await expect(stats.getByRole('link', { name: /Total books/ })).toContainText('3');
  await expect(stats.getByRole('link', { name: /Currently reading/ })).toContainText('1');
  await expect(stats.getByRole('link', { name: /Completed/ })).toContainText('1');
  await expect(page.getByRole('list', { name: 'Recently added' }).getByRole('listitem').first()).toContainText('Thinking, Fast and Slow');

  await page.goto('/#/books');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(3);

  await page.getByLabel('Search by title, author or ISBN').fill('kahneman');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAccessibleName('Thinking, Fast and Slow');
  await page.getByLabel('Search by title, author or ISBN').fill('');

  await page.getByRole('button', { name: 'Filters' }).click();
  const filters = page.getByRole('region', { name: 'Filters' });
  await filters.getByRole('button', { name: 'Psychology' }).click();
  await expect(cards).toHaveCount(2);
  await filters.getByRole('button', { name: 'Completed' }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cards).toHaveCount(3);

  await page.getByLabel('Sort by').selectOption('title');
  await expect(cards.first()).toHaveAccessibleName('Atomic Habits');
  await expect(cards.last()).toHaveAccessibleName('Thinking, Fast and Slow');

  await page.getByRole('button', { name: 'List view' }).click();
  await expect(page.getByRole('list', { name: 'My Books list' }).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Spine view' }).click();
  const spines = page.getByRole('list', { name: 'My Books shelf' }).getByRole('link');
  await expect(spines).toHaveCount(3);
  await expect(spines.first()).toHaveAccessibleName(/^Atomic Habits by James Clear/);
  await page.getByRole('button', { name: 'Grid view' }).click();

  await page.getByLabel('Status of Atomic Habits').selectOption('reading');
  await page.goto('/#/reading');
  await expect(page.getByRole('article')).toHaveCount(2);

  await page.getByLabel('Search by title, author or ISBN').fill('no such book');
  await expect(page.getByText('No books match')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
});

test('adds, edits and deletes notes and quotes, and finds them on the Notes page', async ({ page }) => {
  await addBook(page, { title: 'Make It Stick', author: 'Peter C. Brown', pages: '336', status: 'reading' });

  await page.getByRole('button', { name: 'Add note or quote' }).click();
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.getByText('Write something first.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Retrieval practice beats rereading.');
  await page.getByLabel('Page', { exact: true }).fill('400');
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.getByText('This book has 336 pages.')).toBeVisible();
  await page.getByLabel('Page', { exact: true }).fill('12');
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(page.getByText('Retrieval practice beats rereading.')).toBeVisible();
  await expect(page.getByText(/Note · p\. 12/)).toBeVisible();

  await page.getByRole('button', { name: 'Add note or quote' }).click();
  await page.getByRole('group', { name: 'Type' }).getByRole('button', { name: 'Quote' }).click();
  await page.getByRole('textbox', { name: 'Quote', exact: true }).fill('Learning is deeper when it is effortful.');
  await page.getByRole('button', { name: 'Add quote' }).click();
  await expect(page.getByRole('heading', { name: 'Notes and quotes (2)' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit note' }).click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Spaced retrieval beats rereading.');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Spaced retrieval beats rereading.')).toBeVisible();
  // The list updates before the save has finished writing; the toast comes after it has.
  // Reloading earlier can cancel the write.
  await expect(page.getByText('Saved your changes')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Spaced retrieval beats rereading.')).toBeVisible();

  await page.goto('/#/notes');
  await expect(page.getByRole('heading', { level: 1, name: 'Notes & Quotes' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Saved notes and quotes' }).getByRole('listitem')).toHaveCount(2);
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Quotes' }).click();
  await expect(page.getByRole('list', { name: 'Saved notes and quotes' }).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'All' }).click();
  await page.getByLabel('Search notes and quotes').fill('spaced');
  await expect(page.getByRole('list', { name: 'Saved notes and quotes' }).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: /Make It Stick/ }).click();

  await page.getByRole('button', { name: 'Delete quote' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete quote' }).click();
  await expect(page.getByRole('heading', { name: 'Notes and quotes (1)' })).toBeVisible();
});
