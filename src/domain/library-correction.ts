import type { Library } from './libraries';

export const REPO_URL = 'https://github.com/webobite/personal-book-library';
export const SITE_URL = 'https://webobite.github.io/personal-book-library/';

/**
 * A link that opens the "Library correction" issue form on GitHub with the library filled in.
 * The form asks for a source link, so corrections follow the same real-data rule as the list.
 */
export function correctionIssueUrl(lib: Pick<Library, 'id' | 'name'>): string {
  const params = new URLSearchParams({
    template: 'library-correction.yml',
    title: `Library correction: ${lib.name}`,
    library: `${lib.name} (${lib.id})`,
    page: `${SITE_URL}#/libraries/${encodeURIComponent(lib.id)}`,
  });
  return `${REPO_URL}/issues/new?${params.toString()}`;
}
