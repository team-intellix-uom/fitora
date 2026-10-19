import { BadgeCheck } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const MEMBERSHIPS_ROLES = ['OWNER', 'RECEPTIONIST', 'FINANCE'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.memberships,
      page: () => import('./pages/MembershipsPage'),
      roles: MEMBERSHIPS_ROLES,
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
