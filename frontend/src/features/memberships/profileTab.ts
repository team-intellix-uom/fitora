import { lazy } from 'react';

import { registerMemberProfileTab } from '@/features/members';

import { MEMBERSHIP_TAB_ROLES } from './routes';

/**
 * Adds the "Memberships" tab to the member profile (order 20, reserved in
 * members/builtInTabs.ts). Returns the unregister function.
 *
 * NOT called yet: MemberProfilePage.test.tsx (members) asserts the exact tab list.
 * See docs/contracts.md (request to Member 2); then uncomment the call in index.ts.
 */
export function registerMembershipsTab(): () => void {
  return registerMemberProfileTab({
    id: 'memberships',
    label: 'Memberships',
    order: 20,
    roles: MEMBERSHIP_TAB_ROLES,
    component: lazy(() => import('./components/tabs/MembershipsTab')),
  });
}
