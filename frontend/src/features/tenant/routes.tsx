import { Building2, Settings } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

/** Branches and gym settings are the owner's (docs/api/tenant.md, Roles). */
const SETTINGS_ROLES = ['OWNER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  platform: [
    {
      path: ROUTES.platform.tenants,
      page: () => import('./pages/TenantsPage'),
    },
    {
      path: ROUTES.platform.tenantDetail,
      page: () => import('./pages/TenantDetailPage'),
    },
  ],
  staff: [
    {
      path: ROUTES.app.settings,
      page: () => import('./pages/SettingsPage'),
      roles: SETTINGS_ROLES,
    },
    {
      // Opened from the Settings page, so it has no menu item of its own.
      path: ROUTES.app.branches,
      page: () => import('./pages/BranchesPage'),
      roles: SETTINGS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  platform: [
    {
      label: 'Gyms',
      path: ROUTES.platform.tenants,
      icon: Building2,
      roles: ['SUPER_ADMIN'],
      order: 20,
    },
  ],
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
