/**
 * Public API of the Platform feature — the ONLY file other code may import from:
 *   import { platformFeature } from '@/features/platform';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav } from './routes';

export const platformFeature = defineFeature({ meta: featureMeta, nav });
export { handlers as mockHandlers } from './mocks';
