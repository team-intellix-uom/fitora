import { UserPlus } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const LEADS_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.leads,
      page: () => import('./pages/LeadsPage'),
      roles: LEADS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Leads',
      path: ROUTES.app.leads,
      icon: UserPlus,
      roles: LEADS_ROLES,
      order: 210,
    },
  ],
};
