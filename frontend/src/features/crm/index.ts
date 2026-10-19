/**
 * Public API of the CRM feature — the ONLY file other code may import from:
 *   import { crmFeature } from '@/features/crm';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const crmFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
