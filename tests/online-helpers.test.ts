import { describe, expect, it } from 'vitest';
import { validateMessage } from '@/online/chat';
import { validateRecommendation } from '@/online/community';
import { readOnlineConfig } from '@/online/config';
import { OnlineError, toOnlineError, unwrap } from '@/online/errors';
import { isShareSlug, validateListTitle } from '@/online/lists';
import { validateDisplayName, validateEmail } from '@/online/session';
import { readSnapshot, snapshotOf } from '@/online/snapshot';
import { timeAgo } from '@/features/online/online-ui';
import { makeBook } from './helpers';

describe('online config', () => {
  it('is off without both values', () => {
    expect(readOnlineConfig({})).toBeNull();
    expect(readOnlineConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
    expect(readOnlineConfig({ VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
  });
  it('accepts an https project and keeps only its origin', () => {
    expect(readOnlineConfig({ VITE_SUPABASE_URL: ' https://abc.supabase.co/rest/v1 ', VITE_SUPABASE_ANON_KEY: ' key ' })).toEqual({
      url: 'https://abc.supabase.co',
      key: 'key',
    });
    expect(readOnlineConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'pk' })?.key).toBe('pk');
  });
  it('refuses plain http except on this machine', () => {
    expect(readOnlineConfig({ VITE_SUPABASE_URL: 'http://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
    expect(readOnlineConfig({ VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'k' })?.url).toBe('http://localhost:54321');
    expect(readOnlineConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
  });
});

describe('online errors', () => {
  it('turns database refusals into plain sentences without leaking internals', () => {
    expect(toOnlineError({ code: '42501', message: 'new row violates row-level security policy for table "records"' }).message).toBe(
      "You don't have permission to do that.",
    );
    expect(toOnlineError({ code: '23505', message: 'duplicate key value violates unique constraint "x"' }).reason).toBe('taken');
    expect(toOnlineError({ code: '23514', message: 'check constraint' }).reason).toBe('invalid');
    expect(toOnlineError({ code: 'PGRST301', message: 'JWT expired' }).reason).toBe('signed-out');
  });
  it("shows the database functions' own messages", () => {
    const e = toOnlineError({ code: '54000', message: 'You can post up to 20 recommendations a day.' });
    expect(e.reason).toBe('limit');
    expect(e.message).toBe('You can post up to 20 recommendations a day.');
  });
  it('recognises being offline', () => {
    expect(toOnlineError(new TypeError('Failed to fetch')).reason).toBe('offline');
  });
  it('unwrap returns data or throws an OnlineError', () => {
    expect(unwrap({ data: 1, error: null })).toBe(1);
    expect(() => unwrap({ data: null, error: { code: '23505', message: 'dup' } })).toThrow(OnlineError);
  });
});

describe('what people type', () => {
  it('checks display names, and refuses email addresses so they never become public', () => {
    expect(validateDisplayName('A')).not.toBeNull();
    expect(validateDisplayName('x'.repeat(41))).not.toBeNull();
    expect(validateDisplayName('me@example.com')).not.toBeNull();
    expect(validateDisplayName('bad\u0007name')).not.toBeNull();
    expect(validateDisplayName('  Subham  ')).toBeNull();
  });
  it('checks emails', () => {
    expect(validateEmail('')).not.toBeNull();
    expect(validateEmail('nope')).not.toBeNull();
    expect(validateEmail('reader@example.com')).toBeNull();
  });
  it('checks lists, recommendations and messages', () => {
    expect(validateListTitle('  ')).not.toBeNull();
    expect(validateListTitle('x'.repeat(121))).not.toBeNull();
    expect(validateListTitle('Start here')).toBeNull();
    expect(validateRecommendation('')).not.toBeNull();
    expect(validateRecommendation('So good')).toBeNull();
    expect(validateMessage('', null)).not.toBeNull();
    expect(validateMessage('', { title: 'T', authors: ['A'] })).toBeNull();
    expect(validateMessage('x'.repeat(2001), null)).not.toBeNull();
  });
  it('only accepts real share codes', () => {
    expect(isShareSlug('0123456789abcdef0123456789abcdef')).toBe(true);
    expect(isShareSlug('0123456789ABCDEF0123456789abcdef')).toBe(false);
    expect(isShareSlug('../../etc')).toBe(false);
    expect(isShareSlug(undefined)).toBe(false);
  });
});

describe('book snapshots', () => {
  it('shares only title, authors, ISBN and a web cover, never notes or uploaded covers', () => {
    const book = makeBook({ title: 'Make It Stick', authors: ['Peter Brown'], isbn: '9780674729018', cover: { kind: 'upload', coverId: 'c1' } });
    expect(snapshotOf(book)).toEqual({ title: 'Make It Stick', authors: ['Peter Brown'], isbn: '9780674729018', coverUrl: undefined });
    const web = makeBook({ cover: { kind: 'url', url: 'https://covers.example/1.jpg' } });
    expect(snapshotOf(web).coverUrl).toBe('https://covers.example/1.jpg');
  });
  it('drops anything odd that comes back from the server', () => {
    expect(readSnapshot({ title: 'T', authors: ['A'], coverUrl: 'javascript:alert(1)' })).toBeNull();
    expect(readSnapshot({ title: 'T', authors: ['A'], coverUrl: 'http://insecure.example/x.jpg' })).toBeNull();
    expect(readSnapshot({ title: '', authors: ['A'] })).toBeNull();
    expect(readSnapshot({ title: 'T', authors: 'A' })).toBeNull();
    expect(readSnapshot({ title: 'T', authors: ['A'], isbn: null, coverUrl: null })).toEqual({ title: 'T', authors: ['A'] });
  });
});

describe('timeAgo', () => {
  const now = Date.parse('2026-12-14T10:00:00Z');
  it('reads like a person would say it', () => {
    expect(timeAgo('2026-12-14T09:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-14T09:45:00Z', now)).toBe('15 min ago');
    expect(timeAgo('2026-12-14T07:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-12-11T10:00:00Z', now)).toBe('3 d ago');
    expect(timeAgo(null, now)).toBe('');
  });
});
