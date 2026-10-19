import { Users } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const MEMBERS_ROLES = ['OWNER', 'RECEPTIONIST', 'TRAINER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.members,
      page: () => import('./pages/MembersPage'),
      roles: MEMBERS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Members',
      path: ROUTES.app.members,
      icon: Users,
      roles: MEMBERS_ROLES,
      order: 200,
    },
  ],
};
