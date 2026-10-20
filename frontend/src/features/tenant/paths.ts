import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

export const tenantDetailPath = (tenantId: UUID) =>
  ROUTES.platform.tenantDetail.replace(':tenantId', tenantId);
