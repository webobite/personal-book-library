/**
 * Links built from data we don't write ourselves (OpenStreetMap, the libraries file, a refresh in the
 * browser) must only ever open web pages. A `javascript:` or `data:` address in an `href` would run in
 * this site when clicked, so anything that isn't plain http or https gets no link at all.
 */
export function webLink(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** Escapes text for the few places that need an HTML string, such as Leaflet popups and tooltips. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
