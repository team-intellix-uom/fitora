import type { BadgeVariant } from '@/components/ui';

import { SESSION_STATUS_LABEL, SESSION_STATUS_VARIANT } from '../labels';
import type { ClassSession } from '../types';

type AvailabilityInput = Pick<ClassSession, 'status' | 'startsAt' | 'spotsLeft' | 'waitlistCount'>;

/** Bookings are taken only while the class is scheduled and has not started. */
export function isOpenForBooking(
  session: Pick<ClassSession, 'status' | 'startsAt'>,
  now: Date = new Date(),
): boolean {
  return session.status === 'SCHEDULED' && Date.parse(session.startsAt) > now.getTime();
}

/** The one marker a class shows: spots left, full (with waitlist), or why it is closed. */
export function availabilityOf(
  session: AvailabilityInput,
  now: Date = new Date(),
): { label: string; variant: BadgeVariant } {
  if (session.status !== 'SCHEDULED')
    return {
      label: SESSION_STATUS_LABEL[session.status],
      variant: SESSION_STATUS_VARIANT[session.status],
    };
  if (!isOpenForBooking(session, now)) return { label: 'In progress', variant: 'neutral' };

  const full = session.spotsLeft === 0;
  const spots = full
    ? 'Full'
    : `${session.spotsLeft} ${session.spotsLeft === 1 ? 'spot' : 'spots'} left`;
  return {
    label: session.waitlistCount > 0 ? `${spots} · ${session.waitlistCount} waiting` : spots,
    variant: full ? 'pending' : 'active',
  };
}
