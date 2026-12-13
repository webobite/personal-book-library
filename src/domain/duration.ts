/** Splits seconds into whole hours, minutes and seconds. */
export function splitDuration(totalSec: number): { h: number; m: number; s: number } {
  const safe = Math.max(0, Math.floor(totalSec));
  return { h: Math.floor(safe / 3600), m: Math.floor((safe % 3600) / 60), s: safe % 60 };
}

export function joinDuration(h: number, m: number, s: number): number {
  return Math.max(0, Math.floor(h) * 3600 + Math.floor(m) * 60 + Math.floor(s));
}

/** "4h 05m", "52m", "0m". Seconds are shown only for durations under a minute. */
export function formatDuration(totalSec: number): string {
  const { h, m, s } = splitDuration(totalSec);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m`;
  return s > 0 ? `${s}s` : '0m';
}

/** Parses "h:mm:ss", "h:mm" or plain minutes. Returns undefined when it can't. */
export function parseDuration(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 60;
  const parts = trimmed.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return undefined;
  const nums = parts.map(Number);
  const [h, m, s = 0] = nums as [number, number, number?];
  if (m >= 60 || s >= 60) return undefined;
  return joinDuration(h, m, s);
}
