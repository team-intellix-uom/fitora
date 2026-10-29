import { LayoutDashboard } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

// The Overview page (/platform) and the Gyms screens live in features/tenant,
// since they are built on the tenant API.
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
