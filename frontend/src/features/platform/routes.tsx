import { Building2, LayoutDashboard } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

export const routes: FeatureModule['routes'] = {
  platform: [
    {
      path: ROUTES.platform.home,
      page: () => import('./pages/PlatformHomePage'),
    },
    {
      path: ROUTES.platform.tenants,
      page: () => import('./pages/TenantsPage'),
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
    {
      label: 'Gyms',
      path: ROUTES.platform.tenants,
      icon: Building2,
      roles: ['SUPER_ADMIN'],
      order: 20,
    },
  ],
};
