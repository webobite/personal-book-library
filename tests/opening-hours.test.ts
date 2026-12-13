import { describe, expect, it } from 'vitest';
import { distanceKm, formatDistance, openState, parseOpeningHours } from '@/domain/opening-hours';

// Helper: a moment in Bengaluru time. 2026-12-14 is a Monday.
const ist = (isoLocal: string) => new Date(`${isoLocal}+05:30`);

describe('openState', () => {
  it('reads simple weekly hours in Bengaluru time', () => {
    const h = 'Mo-Sa 09:00-18:00; Su off';
    expect(openState(h, ist('2026-12-14T10:00'))).toEqual({ status: 'open', until: '18:00' });
    expect(openState(h, ist('2026-12-14T18:00'))).toEqual({ status: 'closed' });
    expect(openState(h, ist('2026-12-20T10:00'))).toEqual({ status: 'closed' }); // Sunday
    // 03:30 UTC is 09:00 in Bengaluru, whatever the visitor's own time zone is.
    expect(openState(h, new Date('2026-12-14T03:30:00Z')).status).toBe('open');
  });

  it('handles split hours, day lists, additive rules and 24/7', () => {
    expect(openState('Tu-Su 08:30-12:30,14:00-19:30', ist('2026-12-15T13:00'))).toEqual({ status: 'closed' });
    expect(openState('Tu-Su 08:30-12:30,14:00-19:30', ist('2026-12-15T15:00'))).toEqual({ status: 'open', until: '19:30' });
    expect(openState('Tu-Su 08:30-19:30', ist('2026-12-14T10:00'))).toEqual({ status: 'closed' }); // Monday not listed
    expect(openState('Mo,We,Fr 10:00-17:00', ist('2026-12-16T11:00')).status).toBe('open');
    expect(openState('Mo-Fr 09:00-17:00, Sa 10:00-13:00', ist('2026-12-19T11:00')).status).toBe('open');
    expect(openState('24/7', ist('2026-12-14T03:00'))).toEqual({ status: 'open', until: null });
    expect(openState('Mo-Su 09:00-20:00; Mo off', ist('2026-12-14T10:00')).status).toBe('closed');
    expect(openState('Mo-Sa 09:00-18:00; PH off', ist('2026-12-14T10:00')).status).toBe('open');
  });

  it('says unknown instead of guessing', () => {
    expect(openState(null)).toEqual({ status: 'unknown', reason: 'not-given' });
    for (const h of ['8 am to 8 pm, closed Mondays', 'Jan-Mar Mo-Fr 09:00-17:00', 'Mo-Fr 22:00-02:00', 'Mo-Fr', 'Mo-Fr 09:00-17:00 || "by appointment"']) {
      expect(openState(h, ist('2026-12-14T10:00'))).toEqual({ status: 'unknown', reason: 'not-readable' });
    }
    expect(parseOpeningHours('')).toBeNull();
  });
});

describe('distance', () => {
  it('measures and formats', () => {
    const mgRoad = { lat: 12.9756, lng: 77.6066 };
    const cubbon = { lat: 12.9763, lng: 77.5929 };
    const km = distanceKm(mgRoad, cubbon);
    expect(km).toBeGreaterThan(1.3);
    expect(km).toBeLessThan(1.6);
    expect(formatDistance(0.42)).toBe('420 m away');
    expect(formatDistance(km)).toMatch(/^1\.\d km away$/);
    expect(formatDistance(23.4)).toBe('23 km away');
  });
});
