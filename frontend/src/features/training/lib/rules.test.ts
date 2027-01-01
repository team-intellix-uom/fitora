import type { AvailabilitySlot, OpeningHours } from '../types';

import {
  computeFreeSlots,
  findAvailabilityOverlaps,
  hasTwoDecimals,
  insideLateCancelWindow,
  insideOpeningHours,
  isLateCancel,
  lateCancelAtOf,
  lateCancelHoursOfSession,
  packageBalance,
  packagePricing,
  packageStatus,
  pricePerSession,
  validUntilOf,
} from './rules';
import { dayOfWeekOf, instantAt, localPartsOf, nextDateOn } from './time';

const C = 'branch-c';
const N = 'branch-n';

describe('package maths', () => {
  it('counts completed, no-show and late-cancelled as used and booked as upcoming', () => {
    expect(
      packageBalance(10, [
        'COMPLETED',
        'COMPLETED',
        'NO_SHOW',
        'LATE_CANCELLED',
        'CANCELLED',
        'BOOKED',
        'BOOKED',
      ]),
    ).toEqual({ sessionsUsed: 4, upcomingBooked: 2, balance: 4 });
  });

  it('gives a cancelled session back to the balance', () => {
    expect(packageBalance(5, ['CANCELLED', 'CANCELLED']).balance).toBe(5);
  });

  it('is EXHAUSTED before EXPIRED, and ACTIVE otherwise', () => {
    expect(packageStatus(5, 5, '2026-01-31', '2026-03-01')).toBe('EXHAUSTED');
    expect(packageStatus(5, 4, '2026-01-31', '2026-02-01')).toBe('EXPIRED');
    expect(packageStatus(5, 4, '2026-01-31', '2026-01-31')).toBe('ACTIVE');
    expect(packageStatus(5, 0, '2026-12-31', '2026-01-01')).toBe('ACTIVE');
  });

  it('counts validFrom as day 1', () => {
    expect(validUntilOf('2026-01-01', 30)).toBe('2026-01-30');
    expect(validUntilOf('2026-02-01', 1)).toBe('2026-02-01');
  });

  it('rounds tax half up to 2 decimals', () => {
    expect(packagePricing(42000, 2.5)).toEqual({ subtotal: 42000, taxAmount: 1050, total: 43050 });
    expect(packagePricing(333.3, 15)).toEqual({
      subtotal: 333.3,
      taxAmount: 50,
      total: 383.3,
    });
    expect(packagePricing(12500, 0).total).toBe(12500);
  });

  it('works out the price per session to the cent', () => {
    expect(pricePerSession(43050, 20)).toBe(2152.5);
    expect(pricePerSession(100, 3)).toBe(33.33);
    expect(pricePerSession(0, 5)).toBe(0);
  });

  it('accepts at most 2 decimals', () => {
    expect(hasTwoDecimals(23000)).toBe(true);
    expect(hasTwoDecimals(0.1 + 0.2)).toBe(true);
    expect(hasTwoDecimals(12.345)).toBe(false);
    expect(hasTwoDecimals(Number.NaN)).toBe(false);
  });
});

describe('availability', () => {
  const s = (
    dayOfWeek: AvailabilitySlot['dayOfWeek'],
    start: string,
    end: string,
    branchId = C,
  ) => ({
    dayOfWeek,
    start,
    end,
    branchId,
  });

  it('flags the later of two overlapping slots on the same day, across branches', () => {
    expect(
      findAvailabilityOverlaps([
        s('MONDAY', '06:00', '12:00'),
        s('MONDAY', '11:00', '14:00', N),
        s('TUESDAY', '11:00', '14:00'),
      ]),
    ).toEqual([1]);
  });

  it('allows slots that only touch', () => {
    expect(
      findAvailabilityOverlaps([s('MONDAY', '06:00', '12:00'), s('MONDAY', '12:00', '14:00')]),
    ).toEqual([]);
  });

  it('checks the branch opening hours for the day', () => {
    const hours: OpeningHours[] = [
      { branchId: C, dayOfWeek: 'SUNDAY', open: '07:00', close: '19:00' },
    ];
    expect(insideOpeningHours(s('SUNDAY', '07:00', '19:00'), hours)).toBe(true);
    expect(insideOpeningHours(s('SUNDAY', '06:45', '09:00'), hours)).toBe(false);
    expect(insideOpeningHours(s('MONDAY', '08:00', '09:00'), hours)).toBe(false); // closed
  });
});

describe('late cancel', () => {
  const startAt = '2026-12-30T01:30:00.000Z'; // 07:00 Colombo

  it('is late from exactly startAt − window on', () => {
    expect(lateCancelAtOf(startAt, 12)).toBe('2026-12-29T13:30:00.000Z');
    expect(isLateCancel(startAt, 12, new Date('2026-12-29T13:30:00.000Z'))).toBe(true);
    expect(isLateCancel(startAt, 12, new Date('2026-12-29T13:29:59.999Z'))).toBe(false);
    expect(isLateCancel(startAt, 24, new Date('2026-12-29T13:30:00.000Z'))).toBe(true);
  });

  it('puts a booked session in the window from lateCancelAt until it starts', () => {
    const session = { startAt, lateCancelAt: lateCancelAtOf(startAt, 12) };
    const inside = (now: string) => insideLateCancelWindow(session, new Date(now));
    expect(inside('2026-12-29T13:29:59.999Z')).toBe(false);
    expect(inside('2026-12-29T13:30:00.000Z')).toBe(true);
    expect(inside('2026-12-30T01:29:59.999Z')).toBe(true);
    // Started: no longer a cancel or reschedule at all.
    expect(inside(startAt)).toBe(false);
    expect(lateCancelHoursOfSession(session)).toBe(12);
  });
});

describe('time helpers', () => {
  it('converts between Colombo local times and UTC instants', () => {
    expect(instantAt('2026-12-30', 7 * 60)).toBe('2026-12-30T01:30:00.000Z');
    expect(instantAt('2026-12-30', 2 * 60)).toBe('2026-12-29T20:30:00.000Z');
    expect(localPartsOf('2026-12-29T20:30:00.000Z')).toEqual({ date: '2026-12-30', minutes: 120 });
  });

  it('finds weekdays', () => {
    expect(dayOfWeekOf('2026-12-28')).toBe('MONDAY');
    expect(nextDateOn(['FRIDAY'], '2026-12-28')).toBe('2027-01-01');
    expect(nextDateOn(['MONDAY'], '2026-12-28')).toBe('2026-12-28');
  });
});

describe('free slots', () => {
  const date = '2026-12-28'; // Monday
  const hours: OpeningHours[] = [
    { branchId: C, dayOfWeek: 'MONDAY', open: '05:30', close: '22:00' },
  ];
  const availability: AvailabilitySlot[] = [
    { dayOfWeek: 'MONDAY', start: '06:00', end: '08:00', branchId: C },
    { dayOfWeek: 'MONDAY', start: '09:00', end: '10:00', branchId: N },
  ];
  const now = new Date('2026-12-01T00:00:00Z');
  const startsOf = (busy: { startAt: string; endAt: string }[]) =>
    computeFreeSlots({
      date,
      durationMinutes: 60,
      branchId: C,
      availability,
      openingHours: hours,
      busy,
      now,
    }).map((slot) => localPartsOf(slot.startAt).minutes);

  it('steps every 15 minutes inside the availability at the branch', () => {
    expect(startsOf([])).toEqual([360, 375, 390, 405, 420]);
  });

  it('leaves out starts that overlap a busy session', () => {
    const busy = [{ startAt: instantAt(date, 7 * 60), endAt: instantAt(date, 8 * 60) }];
    expect(startsOf(busy)).toEqual([360]);
  });

  it('leaves out starts in the past', () => {
    const slots = computeFreeSlots({
      date,
      durationMinutes: 60,
      branchId: C,
      availability,
      openingHours: hours,
      busy: [],
      now: new Date(instantAt(date, 6 * 60 + 15)),
    });
    expect(slots.map((x) => localPartsOf(x.startAt).minutes)).toEqual([390, 405, 420]);
  });
});
