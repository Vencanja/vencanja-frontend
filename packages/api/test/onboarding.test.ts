import { businessDate } from '@uspomena/shared';
import { describe, expect, it, vi } from 'vitest';

import { parseOnboarding } from '../src/routes/onboarding.ts';

const wedding = (date: string) => ({
  type: 'wedding',
  partner1: 'Ana',
  partner2: 'Marko',
  date,
  phone: '064 123 4567',
});

const caught = (date: string): unknown => {
  try {
    parseOnboarding(wedding(date), 'sr');
    return null;
  } catch (error) {
    return error;
  }
};

describe('parseOnboarding event date', () => {
  it('rejects today and past dates but accepts a future date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));

    try {
      const today = businessDate();
      const past = new Date(`${today}T00:00:00.000Z`);
      past.setUTCDate(past.getUTCDate() - 1);
      const future = new Date(`${today}T00:00:00.000Z`);
      future.setUTCDate(future.getUTCDate() + 1);

      expect(caught(past.toISOString().slice(0, 10))).toMatchObject({ code: 'eventDateMustBeFuture' });
      expect(caught(today)).toMatchObject({ code: 'eventDateMustBeFuture' });
      expect(caught(future.toISOString().slice(0, 10))).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
