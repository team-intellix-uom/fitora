import type { AvailabilitySlot, OpeningHours } from '../types';

import { availabilitySchema, sortSlots } from './availabilitySchema';

const C = 'branch-colombo';
const N = 'branch-nugegoda';
const hours: OpeningHours[] = [
  { branchId: C, dayOfWeek: 'MONDAY', open: '05:30', close: '22:00' },
  { branchId: N, dayOfWeek: 'MONDAY', open: '06:00', close: '21:00' },
  { branchId: C, dayOfWeek: 'TUESDAY', open: '05:30', close: '22:00' },
];
const slot = (
  start: string,
  end: string,
  over: Partial<AvailabilitySlot> = {},
): AvailabilitySlot => ({ dayOfWeek: 'MONDAY', start, end, branchId: C, ...over });

function issues(slots: AvailabilitySlot[]) {
  const result = availabilitySchema(hours).safeParse({ slots });
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('availabilitySchema', () => {
  it('accepts touching slots and the same hours on different days', () => {
    expect(
      issues([
        slot('06:00', '12:00'),
        slot('12:00', '14:00', { branchId: N }),
        slot('06:00', '12:00', { dayOfWeek: 'TUESDAY' }),
      ]),
    ).toEqual([]);
  });

  it('flags the later of two overlapping slots, across branches too', () => {
    expect(issues([slot('06:00', '12:00'), slot('11:45', '14:00', { branchId: N })])).toEqual([
      { path: 'slots.1', message: 'Overlaps another slot that day' },
    ]);
  });

  it('flags slots outside the branch opening hours, or on a closed day', () => {
    expect(issues([slot('05:30', '09:00', { branchId: N })])).toEqual([
      { path: 'slots.0', message: 'Outside opening hours (06:00–21:00)' },
    ]);
    expect(issues([slot('08:00', '10:00', { dayOfWeek: 'SUNDAY' })])).toEqual([
      { path: 'slots.0', message: 'The branch is closed that day' },
    ]);
  });

  it('needs 15-minute steps and an end after the start', () => {
    expect(issues([slot('06:10', '08:00')])).toEqual([
      { path: 'slots.0.start', message: 'Use 15-minute steps' },
    ]);
    expect(issues([slot('08:00', '08:00')])).toEqual([
      { path: 'slots.0.end', message: 'End after the start' },
    ]);
  });

  it('sorts by day, then start', () => {
    const sorted = sortSlots([
      slot('09:00', '10:00', { dayOfWeek: 'TUESDAY' }),
      slot('16:00', '18:00'),
      slot('06:00', '08:00'),
    ]);
    expect(sorted.map((s) => `${s.dayOfWeek} ${s.start}`)).toEqual([
      'MONDAY 06:00',
      'MONDAY 16:00',
      'TUESDAY 09:00',
    ]);
  });
});
