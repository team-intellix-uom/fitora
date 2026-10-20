/**
 * Public API of the Tenant & Branch feature — the ONLY file other code may import from:
 *   import { tenantFeature, useBranchesQuery } from '@/features/tenant';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const tenantFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';

/** Branches of the signed-in tenant: the data source for the branch switcher. */
export { useBranchesQuery } from './api';
export type { Branch, PlanCode, TenantStatus } from './types';
