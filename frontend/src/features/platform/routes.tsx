import { LayoutDashboard } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

// The Gyms (tenant management) screens live in features/tenant.
export const routes: FeatureModule['routes'] = {
  platform: [
    {
      path: ROUTES.platform.home,
      page: () => import('./pages/PlatformHomePage'),
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  platform: [
    {
      label: 'Overview',
      path: ROUTES.platform.home,
      icon: LayoutDashboard,
      roles: ['SUPER_ADMIN'],
      order: 10,
      end: true,
    },
  ],
};
