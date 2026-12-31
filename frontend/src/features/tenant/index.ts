/**
 * Public API of the Tenant & Settings feature — the ONLY file other code may import from:
 *   import { tenantFeature, useTenantsQuery } from '@/features/tenant';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const tenantFeature = defineFeature({ meta: featureMeta, routes, nav });

/** Gyms for the Super Admin overview (features/platform). */
export { useTenantsQuery } from './api';
export { TenantStatusBadge } from './components/TenantStatusBadge';
export { PLAN_LABEL } from './display';
export { tenantPath, tenantsByStatusPath } from './paths';
export type { TenantStatus, TenantSummary } from './types';

export { handlers as mockHandlers } from './mocks';
