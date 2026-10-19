import { CalendarDays } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const CLASSES_ROLES = ['OWNER', 'RECEPTIONIST', 'TRAINER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.classes,
      page: () => import('./pages/ClassesPage'),
      roles: CLASSES_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Classes',
      path: ROUTES.app.classes,
      icon: CalendarDays,
      roles: CLASSES_ROLES,
      order: 250,
    },
  ],
};
