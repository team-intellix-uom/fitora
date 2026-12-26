import type { ClassSession } from '../types';

import { availabilityOf, isOpenForBooking } from './availability';

const NOW = new Date('2026-10-29T10:00:00Z');
const LATER = '2026-10-29T12:00:00Z';

const label = (over: Partial<ClassSession>) =>
  availabilityOf(
    { status: 'SCHEDULED', startsAt: LATER, spotsLeft: 5, waitlistCount: 0, ...over },
    NOW,
  ).label;

describe('availabilityOf', () => {
  it('shows spots left, full and the waitlist', () => {
    expect(label({})).toBe('5 spots left');
    expect(label({ spotsLeft: 1 })).toBe('1 spot left');
    expect(label({ spotsLeft: 0 })).toBe('Full');
    expect(label({ spotsLeft: 0, waitlistCount: 2 })).toBe('Full · 2 waiting');
  });

  it('shows why a class is closed instead of its spots', () => {
    expect(label({ status: 'CANCELLED' })).toBe('Cancelled');
    expect(label({ status: 'COMPLETED' })).toBe('Completed');
    expect(label({ startsAt: NOW.toISOString() })).toBe('In progress');
  });

  it('closes booking at the start time', () => {
    expect(isOpenForBooking({ status: 'SCHEDULED', startsAt: LATER }, NOW)).toBe(true);
    expect(isOpenForBooking({ status: 'SCHEDULED', startsAt: NOW.toISOString() }, NOW)).toBe(false);
    expect(isOpenForBooking({ status: 'CANCELLED', startsAt: LATER }, NOW)).toBe(false);
  });
});
