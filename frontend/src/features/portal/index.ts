/**
 * Public API of the Member Portal feature — the ONLY file other code may import from:
 *   import { portalFeature } from '@/features/portal';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const portalFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
