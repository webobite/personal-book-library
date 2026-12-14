// Readers of Bengaluru: the companion 3D city (https://github.com/webobite/readers-of-bengaluru), where
// readers walk Cubbon Park, meet and show what they're reading. It shares this app's look and libraries data.

export const READERS_URL = 'https://readers-of-bengaluru.vercel.app/';

/** Libraries you can walk into in the city today: the ids of their entries in the libraries dataset. */
export const READERS_LIBRARIES: ReadonlySet<string> = new Set(['state-central-library', 'indira-priyadarshini-childrens-library']);

/** The link that connects a shelf in the city: opening it there (signed in) saves the code and shows the shelf. */
export function readersShelfLink(code: string): string {
  return `${READERS_URL}?bookshelf=${encodeURIComponent(code)}`;
}
