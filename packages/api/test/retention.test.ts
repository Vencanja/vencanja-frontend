import { describe, expect, it } from 'vitest';

import { purgeAtFor, retentionChanges } from '../src/services/events.ts';

/** SYS-9 purge_at recalculation shared by the organizer date edit and UC-88. */
const event = (overrides: Partial<Parameters<typeof retentionChanges>[0]> = {}) => ({
  date: '2027-06-12',
  retentionMonths: 3,
  purgeAt: purgeAtFor('2027-06-12', 3),
  purgedAt: null,
  ...overrides,
});

describe('retentionChanges', () => {
  it('changes nothing when date and months stay the same', () => {
    expect(retentionChanges(event(), {})).toEqual({});
    expect(retentionChanges(event(), { date: '2027-06-12', retentionMonths: 3 })).toEqual({});
  });

  it('recalculates purge_at and resets the 30-day warning when the date moves later', () => {
    const later = retentionChanges(event(), { date: '2027-08-01' });
    expect(later.purgeAt?.toISOString()).toBe('2027-10-31T23:00:00.000Z');
    expect(later).toHaveProperty('purgeWarned30At', null);
    expect(later).not.toHaveProperty('retentionMonths');
  });

  it('keeps an already-sent warning when the date moves earlier', () => {
    const earlier = retentionChanges(event(), { retentionMonths: 1 });
    expect(earlier.purgeAt?.toISOString()).toBe('2027-07-11T22:00:00.000Z');
    expect(earlier.retentionMonths).toBe(1);
    expect(earlier).not.toHaveProperty('purgeWarned30At');
  });

  it('never changes a purged event', () => {
    expect(retentionChanges(event({ purgedAt: new Date() }), { date: '2028-01-01', retentionMonths: 12 })).toEqual({});
  });
});
