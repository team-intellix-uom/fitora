/**
 * Public API of the Classes feature — the ONLY file other code may import from:
 *   import { classesFeature } from '@/features/classes';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const classesFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
