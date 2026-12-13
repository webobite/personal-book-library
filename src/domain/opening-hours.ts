/**
 * Reads the common, simple forms of OpenStreetMap's `opening_hours` tag, for example
 * "Mo-Sa 09:00-18:00; Su off", "Tu-Su 08:30-12:30,14:00-19:30", "24/7" or "Mo-Fr 09:00-17:00, Sa 10:00-13:00".
 * Anything it can't read with certainty (months, dates, week numbers, holiday-only rules mixed in,
 * free text like "8 am to 8 pm") gives `unknown`. It never guesses.
 * Times are checked in Bengaluru time (IST, UTC+05:30, no daylight saving), wherever the visitor is.
 */

export type OpenState =
  | { status: 'open'; until: string | null }
  | { status: 'closed' }
  | { status: 'unknown'; reason: 'not-given' | 'not-readable' };

type Interval = [number, number]; // minutes from midnight, end may be up to 24*60
type Week = (Interval[] | undefined)[]; // index 0 = Monday

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const IST_OFFSET_MIN = 5 * 60 + 30;

function parseDays(sel: string): number[] | null {
  const out = new Set<number>();
  for (const part of sel.split(',')) {
    const range = part.trim().match(/^([A-Z][a-z])(?:-([A-Z][a-z]))?$/);
    if (!range) return null;
    const from = DAYS.indexOf(range[1]!);
    const to = range[2] ? DAYS.indexOf(range[2]) : from;
    if (from < 0 || to < 0) return null;
    for (let d = from; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === to) break;
    }
  }
  return [...out];
}

function parseTime(t: string): number | null {
  const m = t.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min !== 0)) return null;
  return h * 60 + min;
}

function parseTimes(spec: string): Interval[] | null {
  const out: Interval[] = [];
  for (const part of spec.split(',')) {
    const m = part.trim().match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);
    if (!m) return null;
    const start = parseTime(m[1]!);
    const end = parseTime(m[2]!);
    // Past-midnight ranges are rare for libraries; treat them as unreadable rather than guess.
    if (start === null || end === null || end <= start) return null;
    out.push([start, end]);
  }
  return out;
}

/** Returns the weekly schedule, or null when the value uses syntax this reader doesn't handle. */
export function parseOpeningHours(value: string): Week | null {
  const text = value.trim();
  if (text === '') return null;
  if (text === '24/7') return Array.from({ length: 7 }, () => [[0, 24 * 60]]);
  if (/\|\||"/.test(text)) return null;
  const week: Week = Array.from({ length: 7 }, () => undefined);
  for (const group of text.split(';')) {
    const rules = group.trim().split(/,\s+(?=[A-Z][a-z])/);
    const touched = new Set<number>();
    for (const raw of rules) {
      const rule = raw.trim();
      if (rule === '') continue;
      // "PH off" / "PH 10:00-13:00": public holidays aren't known here, so the rule is skipped.
      if (/^(PH|SH)(\s|$)/.test(rule)) continue;
      const m = rule.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?)(?:,(?:[A-Z][a-z](?:-[A-Z][a-z])?))*)?\s*(.*)$/);
      if (!m) return null;
      const days = m[1] ? parseDays(m[1]) : [0, 1, 2, 3, 4, 5, 6];
      const spec = (m[2] ?? '').trim();
      if (!days || spec === '') return null;
      let intervals: Interval[] | null;
      if (spec === 'off' || spec === 'closed') intervals = [];
      else intervals = parseTimes(spec);
      if (!intervals) return null;
      for (const d of days) {
        // Rules after ";" replace earlier ones for the same day; rules after ", " add to them.
        const base = touched.has(d) ? (week[d] ?? []) : [];
        week[d] = [...base, ...intervals];
        touched.add(d);
      }
    }
  }
  return week.some((d) => d !== undefined) ? week : null;
}

function istParts(now: Date): { day: number; minute: number } {
  const ist = new Date(now.getTime() + IST_OFFSET_MIN * 60_000);
  return { day: (ist.getUTCDay() + 6) % 7, minute: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
}

function hhmm(min: number): string {
  if (min >= 24 * 60) return 'midnight';
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function openState(openingHours: string | null, now: Date = new Date()): OpenState {
  if (!openingHours) return { status: 'unknown', reason: 'not-given' };
  const week = parseOpeningHours(openingHours);
  if (!week) return { status: 'unknown', reason: 'not-readable' };
  const { day, minute } = istParts(now);
  const today = week[day];
  // A day the hours don't mention is closed in OpenStreetMap's format.
  const hit = (today ?? []).find(([s, e]) => minute >= s && minute < e);
  if (!hit) return { status: 'closed' };
  return { status: 'open', until: hit[1] >= 24 * 60 && today?.length === 1 && hit[0] === 0 ? null : hhmm(hit[1]) };
}

/** Distance in kilometres between two points (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}
