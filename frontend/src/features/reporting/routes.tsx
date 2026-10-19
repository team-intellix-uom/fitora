import { ChartColumn, LayoutDashboard } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const DASHBOARD_ROLES = ['OWNER'] as const satisfies readonly Role[];
const REPORTS_ROLES = ['OWNER', 'FINANCE'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.dashboard,
      page: () => import('./pages/DashboardPage'),
      roles: DASHBOARD_ROLES,
    },
    {
      path: ROUTES.app.reports,
      page: () => import('./pages/ReportsPage'),
      roles: REPORTS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Dashboard',
      path: ROUTES.app.dashboard,
      icon: LayoutDashboard,
      roles: DASHBOARD_ROLES,
      order: 10,
    },
    {
      label: 'Reports',
      path: ROUTES.app.reports,
      icon: ChartColumn,
      roles: REPORTS_ROLES,
      order: 800,
    },
  ],
};
