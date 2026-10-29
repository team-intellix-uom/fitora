import { Building2, GitBranch, Settings } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const SETTINGS_ROLES = ['OWNER'] as const satisfies readonly Role[];
const BRANCH_ADMIN_ROLES = ['OWNER'] as const satisfies readonly Role[];
const PLATFORM_ROLES = ['SUPER_ADMIN'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  platform: [
    {
      path: ROUTES.platform.home,
      page: () => import('./pages/PlatformOverviewPage'),
      roles: PLATFORM_ROLES,
    },
    {
      path: ROUTES.platform.tenants,
      page: () => import('./pages/TenantsPage'),
      roles: PLATFORM_ROLES,
    },
    {
      path: ROUTES.platform.tenantDetail,
      page: () => import('./pages/TenantDetailPage'),
      roles: PLATFORM_ROLES,
    },
  ],
  staff: [
    {
      path: ROUTES.app.settings,
      page: () => import('./pages/SettingsPage'),
      roles: SETTINGS_ROLES,
    },
    {
      path: ROUTES.app.branches,
      page: () => import('./pages/BranchesPage'),
      roles: BRANCH_ADMIN_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  platform: [
    {
      label: 'Gyms',
      path: ROUTES.platform.tenants,
      icon: Building2,
      roles: PLATFORM_ROLES,
      order: 20,
    },
  ],
  staff: [
    {
      label: 'Branches',
      path: ROUTES.app.branches,
      icon: GitBranch,
      roles: BRANCH_ADMIN_ROLES,
      order: 890,
    },
    {
      label: 'Settings',
      path: ROUTES.app.settings,
      icon: Settings,
      roles: SETTINGS_ROLES,
      order: 900,
    },
  ],
};
