import type { Role } from '@/lib/auth';

import type { Membership } from '../types';

export interface MembershipActions {
  renew: boolean;
  freeze: boolean;
  unfreeze: boolean;
  cancel: boolean;
}

const STAFF_ACTIONS: readonly Role[] = ['OWNER', 'RECEPTIONIST'];

type ActionTarget = Pick<
  Membership,
  'status' | 'renewalId' | 'currentFreeze' | 'remainingFreezeDays'
> & {
  plan: Pick<Membership['plan'], 'freezeAllowed'>;
};

/**
 * What the signed-in role may do with a membership now (docs/api/memberships.md:
 * status transitions and roles). The server enforces the same rules.
 */
export function membershipActions(m: ActionTarget, role: Role | undefined): MembershipActions {
  const staff = !!role && STAFF_ACTIONS.includes(role);
  const live = m.status === 'ACTIVE' || m.status === 'FROZEN';
  return {
    renew: staff && (live || m.status === 'EXPIRED') && !m.renewalId,
    freeze:
      staff &&
      (m.status === 'ACTIVE' || m.status === 'PENDING') &&
      m.plan.freezeAllowed &&
      !m.currentFreeze &&
      m.remainingFreezeDays > 0,
    unfreeze: staff && !!m.currentFreeze && (live || m.status === 'PENDING'),
    cancel: role === 'OWNER' && (live || m.status === 'PENDING'),
  };
}
