import { alreadyCheckedInMessage, describeAccess } from './accessDisplay';
import type { AccessReasonCode, CheckInResult, MembershipSnapshot } from './types';

const membership: MembershipSnapshot = {
  planName: 'Monthly Standard',
  startDate: '2026-10-25',
  endDate: '2026-10-12',
  daysLeft: 14,
  frozenUntil: '2026-10-30',
  allowedBranchNames: ['Nugegoda'],
  allowedHours: { from: '10:00', to: '16:00' },
};

function result(reasonCode: AccessReasonCode, snapshot: MembershipSnapshot | null = membership) {
  return {
    allowed: reasonCode === 'OK',
    reasonCode,
    message: 'server text is never shown',
    visitId: null,
    checkedInAt: null,
    member: {
      id: 'm1',
      memberNumber: 'MEM-000001',
      fullName: 'Test Member',
      phone: null,
      photoUrl: null,
    },
    membership: snapshot,
    hasHealthWarnings: false,
  } satisfies CheckInResult;
}

describe('describeAccess', () => {
  it.each<[AccessReasonCode, string, { renew: boolean; pay: boolean }]>([
    ['NO_MEMBERSHIP', 'No active membership', { renew: true, pay: true }],
    ['NOT_STARTED', 'Membership starts on 25 Oct', { renew: false, pay: true }],
    ['EXPIRED', 'Expired on 12 Oct', { renew: true, pay: true }],
    ['FROZEN', 'Frozen until 30 Oct', { renew: false, pay: true }],
    ['CANCELLED', 'Membership cancelled', { renew: true, pay: true }],
    [
      'BRANCH_NOT_ALLOWED',
      'Not valid at this branch (valid at Nugegoda)',
      { renew: false, pay: false },
    ],
    ['OUTSIDE_ALLOWED_TIME', 'Outside allowed hours (10:00–16:00)', { renew: false, pay: false }],
    ['MEMBER_ARCHIVED', 'Member is archived', { renew: false, pay: false }],
  ])('%s → "%s"', (code, message, { renew, pay }) => {
    expect(describeAccess(result(code))).toEqual({
      tone: 'denied',
      title: 'Access denied',
      message,
      canRenew: renew,
      canCollectPayment: pay,
    });
  });

  it('OK shows the plan and days left', () => {
    expect(describeAccess(result('OK'))).toEqual({
      tone: 'granted',
      title: 'Access granted',
      message: 'Monthly Standard · 14 days left',
      canRenew: false,
      canCollectPayment: false,
    });
  });

  it.each([
    [1, 'Monthly Standard · 1 day left'],
    [0, 'Monthly Standard · Last day today'],
  ])('OK with %i days left', (daysLeft, message) => {
    expect(describeAccess(result('OK', { ...membership, daysLeft })).message).toBe(message);
  });

  it('falls back to plain words when context is missing', () => {
    const bare: MembershipSnapshot = {
      ...membership,
      frozenUntil: null,
      allowedBranchNames: [],
      allowedHours: null,
    };
    expect(describeAccess(result('FROZEN', bare)).message).toBe('Membership is frozen');
    expect(describeAccess(result('BRANCH_NOT_ALLOWED', bare)).message).toBe(
      'Not valid at this branch',
    );
    expect(describeAccess(result('OUTSIDE_ALLOWED_TIME', bare)).message).toBe(
      'Outside allowed hours',
    );
    expect(describeAccess(result('EXPIRED', null)).message).toBe('Membership expired');
  });
});

describe('alreadyCheckedInMessage', () => {
  it('shows the check-in time in Sri Lanka time', () => {
    // 02:45 UTC = 08:15 Asia/Colombo
    expect(alreadyCheckedInMessage('2026-10-20T02:45:00Z')).toBe('Already checked in at 08:15');
  });
});
