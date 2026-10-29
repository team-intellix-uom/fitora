import type { BadgeVariant } from '@/components/ui';

import type {
  BookingStatus,
  ClassColor,
  EligibilityCode,
  IsoWeekday,
  Recurrence,
  SessionStatus,
} from './types';
import { ELIGIBILITY_CODES } from './types';

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  SCHEDULED: 'Scheduled',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
};

export const SESSION_STATUS_VARIANT: Record<SessionStatus, BadgeVariant> = {
  SCHEDULED: 'active',
  CANCELLED: 'expired',
  COMPLETED: 'neutral',
};

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  BOOKED: 'Booked',
  WAITLISTED: 'Waitlisted',
  CANCELLED: 'Cancelled',
  ATTENDED: 'Attended',
  NO_SHOW: 'No-show',
};

export const BOOKING_STATUS_VARIANT: Record<BookingStatus, BadgeVariant> = {
  BOOKED: 'active',
  WAITLISTED: 'pending',
  CANCELLED: 'neutral',
  ATTENDED: 'active',
  NO_SHOW: 'expired',
};

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  WEEKLY: 'Weekly',
  ONCE: 'One-time',
};

export const WEEKDAY_LABEL: Record<IsoWeekday, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

export const CLASS_COLOR_LABEL: Record<ClassColor, string> = {
  BRAND: 'Orange',
  INFO: 'Blue',
  SUCCESS: 'Green',
  WARNING: 'Amber',
  DANGER: 'Red',
  NEUTRAL: 'Grey',
};

/** Token classes per class colour (no hex values outside styles/tokens.ts). */
export const CLASS_COLOR_CLASSES: Record<
  ClassColor,
  { swatch: string; stripe: string; subtle: string }
> = {
  BRAND: {
    swatch: 'bg-brand-primary',
    stripe: 'border-l-brand-primary',
    subtle: 'bg-brand-subtle',
  },
  INFO: { swatch: 'bg-info', stripe: 'border-l-info', subtle: 'bg-info-subtle' },
  SUCCESS: { swatch: 'bg-success', stripe: 'border-l-success', subtle: 'bg-success-subtle' },
  WARNING: { swatch: 'bg-warning', stripe: 'border-l-warning', subtle: 'bg-warning-subtle' },
  DANGER: { swatch: 'bg-danger', stripe: 'border-l-danger', subtle: 'bg-danger-subtle' },
  NEUTRAL: { swatch: 'bg-carbon-500', stripe: 'border-l-carbon-500', subtle: 'bg-carbon-100' },
};

/** Short name of each eligibility failure (badges, alert titles). */
export const ELIGIBILITY_LABEL: Record<EligibilityCode, string> = {
  NO_MEMBERSHIP: 'No membership',
  NOT_STARTED: 'Membership not started',
  EXPIRED: 'Membership expired',
  FROZEN: 'Membership frozen',
  CANCELLED: 'Membership cancelled',
  BRANCH_NOT_ALLOWED: 'Branch not allowed',
  OUTSIDE_ALLOWED_TIME: 'Outside allowed time',
  MEMBER_ARCHIVED: 'Member archived',
  CLASSES_NOT_INCLUDED: 'Classes not included',
};

/** Staff-facing explanation for each eligibility failure. */
export const ELIGIBILITY_MESSAGE: Record<EligibilityCode, string> = {
  NO_MEMBERSHIP: 'This member has no membership. Sell a membership before booking a class.',
  NOT_STARTED: 'This member’s membership has not started yet on the class date.',
  EXPIRED: 'This member’s membership has expired. Renew it before booking.',
  FROZEN: 'This member’s membership is frozen on the class date.',
  CANCELLED: 'This member’s membership has been cancelled.',
  BRANCH_NOT_ALLOWED: 'This member’s plan does not cover this branch.',
  OUTSIDE_ALLOWED_TIME: 'This member’s plan does not allow classes at this time.',
  MEMBER_ARCHIVED: 'This member is archived. Restore them before booking.',
  CLASSES_NOT_INCLUDED: 'This member’s plan does not include group classes.',
};

export function isEligibilityCode(code: string | undefined): code is EligibilityCode {
  return (ELIGIBILITY_CODES as readonly string[]).includes(code ?? '');
}

/** Active flag of rooms and class types (Badge label + colour). */
export const ACTIVE_LABEL = { true: 'Active', false: 'Inactive' } as const;
export const ACTIVE_VARIANT: Record<'true' | 'false', BadgeVariant> = {
  true: 'active',
  false: 'neutral',
};
