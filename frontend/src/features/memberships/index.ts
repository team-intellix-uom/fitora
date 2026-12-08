/**
 * Public API of the Memberships feature — the ONLY file other code may import from:
 *   import { membershipsFeature } from '@/features/memberships';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { registerMembershipsTab } from './profileTab';
import { nav, routes } from './routes';

export const membershipsFeature = defineFeature({ meta: featureMeta, routes, nav });

// "Memberships" tab on the member profile (order 20, reserved in members/builtInTabs.ts).
registerMembershipsTab();
export { registerMembershipsTab };

// Membership status for other features (e.g. the members list).
export { useMemberMembershipStatus } from './api';
export {
  MembershipStatusBadge,
  type MembershipStatusBadgeProps,
} from './components/MembershipStatusBadge';
export type { MembershipStatus, MembershipStatusSummary } from './types';

export { handlers as mockHandlers } from './mocks';
