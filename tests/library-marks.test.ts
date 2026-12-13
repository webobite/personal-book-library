import { beforeEach, describe, expect, it } from 'vitest';
import { MARKS_KEY, matchesMarkFilter, readMarks, setFavourite, setVisited } from '@/data/library-marks';
import { correctionIssueUrl } from '@/domain/library-correction';

describe('visited and favourite marks', () => {
  beforeEach(() => localStorage.clear());

  it('saves, combines and removes marks', () => {
    setFavourite('a', true);
    setVisited('a', true, localStorage, '2026-12-14');
    expect(readMarks()).toEqual({ a: { favourite: true, visitedOn: '2026-12-14' } });
    setFavourite('a', false);
    expect(readMarks()).toEqual({ a: { visitedOn: '2026-12-14' } });
    setVisited('a', false);
    expect(readMarks()).toEqual({});
  });

  it('ignores broken or unexpected stored data', () => {
    localStorage.setItem(MARKS_KEY, '{not json');
    expect(readMarks()).toEqual({});
    localStorage.setItem(MARKS_KEY, JSON.stringify({ a: { favourite: 'yes', visitedOn: 'yesterday' }, b: { favourite: true } }));
    expect(readMarks()).toEqual({ b: { favourite: true } });
  });

  it('filters', () => {
    expect(matchesMarkFilter({ favourite: true }, 'favourites')).toBe(true);
    expect(matchesMarkFilter(undefined, 'favourites')).toBe(false);
    expect(matchesMarkFilter({ visitedOn: '2026-12-14' }, 'visited')).toBe(true);
    expect(matchesMarkFilter({ visitedOn: '2026-12-14' }, 'not-visited')).toBe(false);
    expect(matchesMarkFilter(undefined, 'not-visited')).toBe(true);
    expect(matchesMarkFilter(undefined, 'all')).toBe(true);
  });
});

describe('correctionIssueUrl', () => {
  it('opens the correction form with the library filled in', () => {
    const url = new URL(correctionIssueUrl({ id: 'state-central-library', name: 'State Central Library' }));
    expect(url.origin + url.pathname).toBe('https://github.com/webobite/personal-book-library/issues/new');
    expect(url.searchParams.get('template')).toBe('library-correction.yml');
    expect(url.searchParams.get('title')).toBe('Library correction: State Central Library');
    expect(url.searchParams.get('library')).toBe('State Central Library (state-central-library)');
    expect(url.searchParams.get('page')).toBe('https://webobite.github.io/personal-book-library/#/libraries/state-central-library');
  });
});
