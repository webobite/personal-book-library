import { describe, expect, it } from 'vitest';
import { parseCsv } from '@/domain/csv';
import { detectSource, planReadingImport } from '@/domain/reading-import';
import { makeBook } from './helpers';

const NOW = '2026-12-15T10:00:00.000Z';
let n = 0;
const nextId = () => `imp-${++n}`;

const GOODREADS_HEADER =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';

const STORYGRAPH_HEADER =
  'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?';

describe('reading a CSV file', () => {
  it('handles quotes, doubled quotes, commas and line breaks inside quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi""","two\nlines"\r\n1,2,3,4\n')).toEqual([
      ['a', 'b, c', 'say "hi"', 'two\nlines'],
      ['1', '2', '3', '4'],
    ]);
  });

  it('drops a byte-order mark and blank lines', () => {
    expect(parseCsv('﻿Title,Author\n\nDune,Frank Herbert\n')).toEqual([
      ['Title', 'Author'],
      ['Dune', 'Frank Herbert'],
    ]);
  });

  it('keeps an empty last field', () => {
    expect(parseCsv('a,b,\n')).toEqual([['a', 'b', '']]);
  });
});

describe('recognising the export', () => {
  it('tells Goodreads and StoryGraph apart', () => {
    expect(detectSource(GOODREADS_HEADER.split(','))).toBe('goodreads');
    expect(detectSource(STORYGRAPH_HEADER.split(','))).toBe('storygraph');
    expect(detectSource(['name', 'email'])).toBeUndefined();
  });

  it('refuses a file that is not a reading export', () => {
    const result = planReadingImport('name,email\nA,a@example.com\n', [], NOW, nextId);
    expect(result).toEqual({ ok: false, error: 'This file is not a Goodreads or StoryGraph library export.' });
  });
});

describe('importing a Goodreads export', () => {
  const csv = [
    GOODREADS_HEADER,
    '1,Make It Stick,Peter C. Brown,"Brown, Peter C.","Henry L. Roediger III, Mark A. McDaniel","=""0674729013""","=""9780674729018""",5,4.2,Belknap Press,Hardcover,336,2014,2014,2026/03/04,2026/01/10,,,read,,,,1,0',
    '2,Dune,Frank Herbert,"Herbert, Frank",,"=""""","=""""",0,4.3,Ace,Kindle Edition,,1965,1965,,2026/02/01,,,currently-reading,,,,0,0',
    '3,Project Hail Mary,Andy Weir,"Weir, Andy",,,,0,4.5,Audible Studios,Audible Audio,,2021,2021,,2026/02/02,,,to-read,,,,0,0',
    '4,Dune,Frank Herbert,"Herbert, Frank",,,,0,4.3,Ace,Paperback,600,1965,1965,,2026/02/03,,,to-read,,,,0,0',
    '5,,Nobody,,,,,0,0,,Paperback,,,,,,,,to-read,,,,0,0',
  ].join('\n');

  it('maps each row to a book', () => {
    const result = planReadingImport(csv, [], NOW, nextId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { books } = result.plan.backup.data;
    expect(result.plan.source).toBe('goodreads');
    expect(books).toHaveLength(3);

    const [stick, dune, hailMary] = books;
    expect(stick).toMatchObject({
      title: 'Make It Stick',
      authors: ['Peter C. Brown', 'Henry L. Roediger III', 'Mark A. McDaniel'],
      isbn: '9780674729018',
      format: 'physical',
      status: 'completed',
      rating: 5,
      publisher: 'Belknap Press',
      totalPages: 336,
      currentPage: 336,
      completedOn: '2026-03-04',
      createdAt: '2026-01-10T00:00:00.000Z',
    });
    expect(dune).toMatchObject({ format: 'ebook', status: 'reading', currentPage: 0 });
    expect(dune?.rating).toBeUndefined();
    expect(dune?.isbn).toBeUndefined();
    expect(hailMary).toMatchObject({ format: 'audiobook', status: 'want_to_read' });
  });

  it('skips repeats in the file and rows without a title', () => {
    const result = planReadingImport(csv, [], NOW, nextId);
    if (!result.ok) throw new Error(result.error);
    expect(result.plan.skipped).toEqual([
      { title: 'Dune', reason: 'duplicate-in-file' },
      { title: 'Untitled row', reason: 'missing-title-or-author' },
    ]);
  });

  it('skips books already in the library by ISBN or by title and author', () => {
    const existing = [
      makeBook({ title: 'Something else', isbn: '9780674729018' }),
      makeBook({ title: 'dune', authors: ['Frank  Herbert'] }),
    ];
    const result = planReadingImport(csv, existing, NOW, nextId);
    if (!result.ok) throw new Error(result.error);
    expect(result.plan.backup.data.books.map((b) => b.title)).toEqual(['Project Hail Mary']);
    expect(result.plan.skipped.filter((s) => s.reason === 'already-here').map((s) => s.title)).toEqual([
      'Make It Stick',
      'Dune',
      'Dune',
    ]);
  });
});

describe('importing a StoryGraph export', () => {
  const csv = [
    STORYGRAPH_HEADER,
    'Piranesi,Susanna Clarke,,9781635575637,hardcover,read,2026/01/05,2026/02/14,2026/02/01-2026/02/14,1,,,,,,,,4.75,,,,,No',
    'The Overstory,Richard Powers,,,digital,did-not-finish,2026/01/06,,,0,,,,,,,,,,,,,No',
    'Middlemarch,George Eliot,,,paperback,paused,2026/01/07,,,0,,,,,,,,,,,,,No',
    'Circe,Madeline Miller,,,audio,to-read,2026/01/08,,,0,,,,,,,,,,,,,No',
  ].join('\n');

  it('maps reading status, format and a half-star rating', () => {
    const result = planReadingImport(csv, [], NOW, nextId);
    if (!result.ok) throw new Error(result.error);
    const books = result.plan.backup.data.books;
    expect(result.plan.source).toBe('storygraph');
    expect(books.map((b) => [b.title, b.status, b.format])).toEqual([
      ['Piranesi', 'completed', 'physical'],
      ['The Overstory', 'dropped', 'ebook'],
      ['Middlemarch', 'on_hold', 'physical'],
      ['Circe', 'want_to_read', 'audiobook'],
    ]);
    expect(books[0]).toMatchObject({ rating: 5, completedOn: '2026-02-14', isbn: '9781635575637', currentPage: 0 });
  });
});
