/**
 * Public API of the Training feature — the ONLY file other code may import from:
 *   import { trainingFeature } from '@/features/training';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const trainingFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
