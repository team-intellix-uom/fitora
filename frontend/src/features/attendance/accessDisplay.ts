import { formatShortDate, formatTime } from './dates';
import type { AccessReasonCode, CheckInResult, MembershipSnapshot } from './types';

/**
 * Plain-words copy for check-in decisions. The UI never shows the server's
 * `message`; it builds its own from `reasonCode` (docs/api/attendance.md).
 */
export interface AccessDisplay {
  tone: 'granted' | 'denied';
  title: 'Access granted' | 'Access denied';
  message: string;
  /** Link to Member 3's sell flow. */
  canRenew: boolean;
  /** Open the payment dialog (Member 4). */
  canCollectPayment: boolean;
}

const RENEWABLE: readonly AccessReasonCode[] = ['EXPIRED', 'NO_MEMBERSHIP', 'CANCELLED'];
/** Unpaid dues are the usual reason a frozen/future membership needs the desk. */
const PAYABLE: readonly AccessReasonCode[] = [...RENEWABLE, 'FROZEN', 'NOT_STARTED'];

const dated = (text: string, date: string | null | undefined, fallback: string) =>
  date ? `${text} ${formatShortDate(date)}` : fallback;

function daysLeftText(days: number): string {
  if (days <= 0) return 'Last day today';
  return days === 1 ? '1 day left' : `${days} days left`;
}

function deniedMessage(code: AccessReasonCode, m: MembershipSnapshot | null): string {
  switch (code) {
    case 'NO_MEMBERSHIP':
      return 'No active membership';
    case 'NOT_STARTED':
      return dated('Membership starts on', m?.startDate, 'Membership has not started');
    case 'EXPIRED':
      return dated('Expired on', m?.endDate, 'Membership expired');
    case 'FROZEN':
      return dated('Frozen until', m?.frozenUntil, 'Membership is frozen');
    case 'CANCELLED':
      return 'Membership cancelled';
    case 'BRANCH_NOT_ALLOWED':
      return m?.allowedBranchNames.length
        ? `Not valid at this branch (valid at ${m.allowedBranchNames.join(', ')})`
        : 'Not valid at this branch';
    case 'OUTSIDE_ALLOWED_TIME':
      return m?.allowedHours
        ? `Outside allowed hours (${m.allowedHours.from}–${m.allowedHours.to})`
        : 'Outside allowed hours';
    case 'MEMBER_ARCHIVED':
      return 'Member is archived';
    case 'OK':
      return '';
  }
}

export function describeAccess(result: CheckInResult): AccessDisplay {
  const code = result.reasonCode;
  if (result.allowed && code === 'OK') {
    const m = result.membership;
    return {
      tone: 'granted',
      title: 'Access granted',
      message: m ? `${m.planName} · ${daysLeftText(m.daysLeft)}` : 'Welcome in',
      canRenew: false,
      canCollectPayment: false,
    };
  }
  return {
    tone: 'denied',
    title: 'Access denied',
    message: deniedMessage(code, result.membership) || 'Access denied',
    canRenew: RENEWABLE.includes(code),
    canCollectPayment: PAYABLE.includes(code),
  };
}

/** 409 ALREADY_CHECKED_IN */
export function alreadyCheckedInMessage(checkedInAt: string): string {
  return `Already checked in at ${formatTime(checkedInAt)}`;
}

/** 404 MEMBER_NOT_FOUND */
export const MEMBER_NOT_FOUND_TITLE = 'Member not found';
export const MEMBER_NOT_FOUND_MESSAGE =
  'No member matches this card. Check the code, or search by name.';
