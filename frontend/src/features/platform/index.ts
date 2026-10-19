/**
 * Public API of the Platform feature — the ONLY file other code may import from:
 *   import { platformFeature } from '@/features/platform';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const platformFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
