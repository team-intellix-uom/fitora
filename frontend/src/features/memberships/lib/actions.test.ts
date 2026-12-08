import type { MembershipStatus } from '../types';

import { membershipActions } from './actions';

const base = {
  status: 'ACTIVE' as MembershipStatus,
  renewalId: null,
  currentFreeze: null,
  remainingFreezeDays: 14,
  plan: { freezeAllowed: true },
};

const freeze = {
  id: 'f1',
  startDate: '2026-10-27',
  endDate: '2026-11-02',
  days: 7,
  reason: 'Injury',
  createdAt: '2026-10-26T04:30:00Z',
  unfrozenAt: null,
};

describe('membershipActions', () => {
  it.each([
    ['PENDING', { renew: false, freeze: true, unfreeze: false, cancel: true }],
    ['ACTIVE', { renew: true, freeze: true, unfreeze: false, cancel: true }],
    ['EXPIRED', { renew: true, freeze: false, unfreeze: false, cancel: false }],
    ['CANCELLED', { renew: false, freeze: false, unfreeze: false, cancel: false }],
  ] as const)('OWNER on %s', (status, expected) => {
    expect(membershipActions({ ...base, status }, 'OWNER')).toEqual(expected);
  });

  it('FROZEN with a running freeze: unfreeze, renew and cancel, no second freeze', () => {
    expect(
      membershipActions({ ...base, status: 'FROZEN', currentFreeze: freeze }, 'OWNER'),
    ).toEqual({ renew: true, freeze: false, unfreeze: true, cancel: true });
  });

  it('only the owner cancels', () => {
    expect(membershipActions(base, 'RECEPTIONIST')).toMatchObject({ renew: true, cancel: false });
  });

  it('other roles get nothing', () => {
    expect(membershipActions(base, 'FINANCE')).toEqual({
      renew: false,
      freeze: false,
      unfreeze: false,
      cancel: false,
    });
    expect(membershipActions(base, undefined).renew).toBe(false);
  });

  it('a renewed membership cannot be renewed again', () => {
    expect(membershipActions({ ...base, renewalId: 'r1' }, 'OWNER').renew).toBe(false);
  });

  it('no freeze when the plan forbids it or no days are left', () => {
    expect(membershipActions({ ...base, plan: { freezeAllowed: false } }, 'OWNER').freeze).toBe(
      false,
    );
    expect(membershipActions({ ...base, remainingFreezeDays: 0 }, 'OWNER').freeze).toBe(false);
  });
});
