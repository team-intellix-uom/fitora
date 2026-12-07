import { lazy } from 'react';

import { registerMemberProfileTab } from '@/features/members';

import { MEMBERSHIP_TAB_ROLES } from './routes';

/**
 * Adds the "Memberships" tab to the member profile (order 20, reserved in
 * members/builtInTabs.ts). Called once from index.ts; returns the unregister function.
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
