/**
 * Book-cloth shades for typeset covers and spines. Each pairs a cloth colour
 * with an ink that reads on it at WCAG AA or better. Picked by a stable hash of
 * the title so a book keeps its colour everywhere.
 */
export interface Cloth {
  name: string;
  bg: string;
  ink: string;
}

export const CLOTHS: readonly Cloth[] = [
  { name: 'oxblood', bg: 'oklch(0.38 0.1 22)', ink: 'oklch(0.95 0.02 80)' },
  { name: 'laterite', bg: 'oklch(0.47 0.12 40)', ink: 'oklch(0.97 0.015 80)' },
  { name: 'ochre', bg: 'oklch(0.72 0.12 78)', ink: 'oklch(0.22 0.03 60)' },
  { name: 'olive', bg: 'oklch(0.43 0.07 115)', ink: 'oklch(0.96 0.02 95)' },
  { name: 'bottle', bg: 'oklch(0.36 0.06 165)', ink: 'oklch(0.95 0.02 120)' },
  { name: 'teal', bg: 'oklch(0.42 0.06 210)', ink: 'oklch(0.96 0.015 200)' },
  { name: 'indigo cloth', bg: 'oklch(0.33 0.06 265)', ink: 'oklch(0.94 0.02 85)' },
  { name: 'plum', bg: 'oklch(0.36 0.07 335)', ink: 'oklch(0.95 0.02 60)' },
  { name: 'linen', bg: 'oklch(0.88 0.025 85)', ink: 'oklch(0.25 0.02 60)' },
  { name: 'charcoal', bg: 'oklch(0.28 0.01 60)', ink: 'oklch(0.93 0.03 80)' },
];

export function hashText(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

export function clothFor(title: string): Cloth {
  return CLOTHS[hashText(title) % CLOTHS.length] ?? CLOTHS[0]!;
}
