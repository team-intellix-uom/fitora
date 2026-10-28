import type { BadgeVariant } from '@/components/ui';

import type {
  AccessRules,
  AccessScope,
  DayOfWeek,
  DurationUnit,
  MembershipEventType,
  MembershipStatus,
  MembershipTransactionType,
  PlanStatus,
} from './types';

export const DURATION_UNIT_LABEL: Record<DurationUnit, string> = {
  DAYS: 'Days',
  WEEKS: 'Weeks',
  MONTHS: 'Months',
  YEARS: 'Years',
};

export const ACCESS_SCOPE_LABEL: Record<AccessScope, string> = {
  ALL_BRANCHES: 'All branches',
  SELECTED_BRANCHES: 'Selected branches',
};

export const DAY_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export const DAY_SHORT_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  ACTIVE: 'Active',
  ARCHIVED: 'Archived',
};

/**
 * "All branches, any time" / "Colombo · Mon–Fri 06:00–16:00, Sat 13:00–18:00".
 * `branchName` resolves ids; windows sharing the same hours are grouped.
 */
export function describeAccess(access: AccessRules, branchName: (id: string) => string): string {
  const where =
    access.scope === 'ALL_BRANCHES'
      ? 'All branches'
      : access.branchIds.map(branchName).join(', ') || 'No branches';
  if (!access.timeWindows.length) return `${where}, any time`;

  const byHours = new Map<string, DayOfWeek[]>();
  for (const w of access.timeWindows) {
    const key = `${w.start}–${w.end}`;
    byHours.set(key, [...(byHours.get(key) ?? []), w.dayOfWeek]);
  }
  const parts = [...byHours].map(([hours, days]) => `${dayRange(days)} ${hours}`);
  return `${where} · ${parts.join(', ')}`;
}

const DAY_ORDER: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

/** [MON, TUE, WED] -> "Mon–Wed"; [MON, WED] -> "Mon, Wed". */
function dayRange(days: DayOfWeek[]): string {
  const sorted = [...new Set(days)].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
  const consecutive = sorted.every(
    (d, i) => i === 0 || DAY_ORDER.indexOf(d) === DAY_ORDER.indexOf(sorted[i - 1]!) + 1,
  );
  if (sorted.length > 2 && consecutive) {
    return `${DAY_SHORT_LABEL[sorted[0]!]}–${DAY_SHORT_LABEL[sorted[sorted.length - 1]!]}`;
  }
  return sorted.map((d) => DAY_SHORT_LABEL[d]).join(', ');
}

/** Status in words + Badge colour; the label always carries the meaning. */
export const MEMBERSHIP_STATUS_DISPLAY: Record<
  MembershipStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING: { label: 'Pending', variant: 'pending' },
  ACTIVE: { label: 'Active', variant: 'active' },
  FROZEN: { label: 'Frozen', variant: 'neutral' },
  EXPIRED: { label: 'Expired', variant: 'expired' },
  CANCELLED: { label: 'Cancelled', variant: 'expired' },
};

export const MEMBERSHIP_EVENT_LABEL: Record<MembershipEventType, string> = {
  SOLD: 'Sold',
  RENEWED: 'Renewed',
  ACTIVATED: 'Started',
  FROZEN: 'Frozen',
  UNFROZEN: 'Freeze ended',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

export const MEMBERSHIP_TRANSACTION_LABEL: Record<MembershipTransactionType, string> = {
  SALE: 'Sale',
  RENEWAL: 'Renewal',
};
