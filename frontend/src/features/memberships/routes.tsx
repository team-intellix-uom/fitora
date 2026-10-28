import { BadgeCheck } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

import { MEMBERSHIPS_PATHS } from './paths';

// TODO(contracts): confirm the role matrix with the backend authorisation rules
// (docs/api/memberships.md#roles).
const MEMBERSHIPS_ROLES = ['OWNER', 'RECEPTIONIST', 'FINANCE'] as const satisfies readonly Role[];
const PLAN_ADMIN_ROLES = ['OWNER'] as const satisfies readonly Role[];
const SELL_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
/** Member profile tab: the roles that open profiles and may read memberships. */
export const MEMBERSHIP_TAB_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.memberships,
      page: () => import('./pages/MembershipsPage'),
      roles: MEMBERSHIPS_ROLES,
    },
    {
      path: MEMBERSHIPS_PATHS.plans,
      page: () => import('./pages/PlansPage'),
      roles: PLAN_ADMIN_ROLES,
    },
    {
      path: MEMBERSHIPS_PATHS.sell,
      page: () => import('./pages/SellMembershipPage'),
      roles: SELL_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Memberships',
      path: ROUTES.app.memberships,
      icon: BadgeCheck,
      roles: MEMBERSHIPS_ROLES,
      order: 220,
    },
  ],
};
