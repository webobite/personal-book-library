import { describe, expect, it } from 'vitest';
import { escapeHtml, webLink } from '@/lib/safe-url';

describe('webLink', () => {
  it('keeps ordinary web addresses', () => {
    expect(webLink('https://www.openstreetmap.org/node/1')).toBe('https://www.openstreetmap.org/node/1');
    expect(webLink('http://example.org/library')).toBe('http://example.org/library');
  });

  it('drops addresses that would run code or are not web pages', () => {
    expect(webLink('javascript:alert(1)')).toBeUndefined();
    expect(webLink(' JavaScript:alert(1)')).toBeUndefined();
    expect(webLink('data:text/html,<script>alert(1)</script>')).toBeUndefined();
    expect(webLink('vbscript:msgbox(1)')).toBeUndefined();
    expect(webLink('file:///etc/passwd')).toBeUndefined();
  });

  it('drops empty and malformed values', () => {
    expect(webLink(null)).toBeUndefined();
    expect(webLink(undefined)).toBeUndefined();
    expect(webLink('')).toBeUndefined();
    expect(webLink('not a url')).toBeUndefined();
  });
});

describe('escapeHtml', () => {
  it('turns markup into plain text', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(escapeHtml("Tom & Jerry's")).toBe('Tom &amp; Jerry&#39;s');
  });
});
