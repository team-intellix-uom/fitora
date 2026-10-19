/**
 * Public API of the Attendance feature — the ONLY file other code may import from:
 *   import { attendanceFeature } from '@/features/attendance';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const attendanceFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
