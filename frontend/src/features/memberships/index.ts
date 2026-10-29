/**
 * Public API of the Memberships feature — the ONLY file other code may import from:
 *   import { membershipsFeature } from '@/features/memberships';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { registerMembershipsTab } from './profileTab';
import { nav, routes } from './routes';

export const membershipsFeature = defineFeature({ meta: featureMeta, routes, nav });

// TODO(memberships): enable once Member 2 updates MemberProfilePage.test.tsx
// (docs/contracts.md request, 2026-10-29). Enabling is uncommenting this line:
// registerMembershipsTab();
export { registerMembershipsTab };

// Membership status for other features (e.g. the members list).
export { useMemberMembershipStatus } from './api';
export {
  MembershipStatusBadge,
  type MembershipStatusBadgeProps,
} from './components/MembershipStatusBadge';
export type { MembershipStatus, MembershipStatusSummary } from './types';

export { handlers as mockHandlers } from './mocks';
