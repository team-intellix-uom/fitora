/**
 * Public API of the Attendance feature — the ONLY file other code may import from:
 *   import { attendanceFeature } from '@/features/attendance';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { registerAttendanceTab } from './profileTab';
import { nav, routes } from './routes';

export const attendanceFeature = defineFeature({ meta: featureMeta, routes, nav });

// "Attendance" tab on the member profile (order 60, reserved in members/builtInTabs.ts).
registerAttendanceTab();
export { registerAttendanceTab };

export { handlers as mockHandlers } from './mocks';
