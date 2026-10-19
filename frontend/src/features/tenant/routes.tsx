import { Settings } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const SETTINGS_ROLES = ['OWNER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.settings,
      page: () => import('./pages/SettingsPage'),
      roles: SETTINGS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Settings',
      path: ROUTES.app.settings,
      icon: Settings,
      roles: SETTINGS_ROLES,
      order: 900,
    },
  ],
};
