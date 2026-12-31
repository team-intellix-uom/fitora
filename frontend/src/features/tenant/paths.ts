import { generatePath } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

import type { TenantStatus } from './types';

/** `/platform/tenants/{id}` */
export const tenantPath = (tenantId: UUID) =>
  generatePath(ROUTES.platform.tenantDetail, { tenantId });

/** The gyms list showing one status. */
export const tenantsByStatusPath = (status: TenantStatus) =>
  `${ROUTES.platform.tenants}?status=${status}`;
