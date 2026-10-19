/**
 * Public API of the Reporting feature — the ONLY file other code may import from:
 *   import { reportingFeature } from '@/features/reporting';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const reportingFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
