import { ChartColumn, LayoutDashboard } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule, FeatureRoute } from '@/lib/router';
import { isMockApiEnabled } from '@/mocks/enabled';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const DASHBOARD_ROLES = ['OWNER'] as const satisfies readonly Role[];
const REPORTS_ROLES = ['OWNER', 'FINANCE'] as const satisfies readonly Role[];

export const REPORTS_PREVIEW_PATH = `${ROUTES.app.reports}/preview`;

/** Dev-only component preview; registered only when the mock API is on. No nav item. */
const previewRoutes: FeatureRoute[] = isMockApiEnabled()
  ? [
      {
        path: REPORTS_PREVIEW_PATH,
        page: () => import('./pages/ReportsPreviewPage'),
        roles: REPORTS_ROLES,
      },
    ]
  : [];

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
    ...previewRoutes,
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
