/**
 * Public API of the Memberships feature — the ONLY file other code may import from:
 *   import { membershipsFeature } from '@/features/memberships';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const membershipsFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
