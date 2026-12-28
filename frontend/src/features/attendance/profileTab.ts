import { lazy } from 'react';

import { registerMemberProfileTab } from '@/features/members';

import { ATTENDANCE_ROLES } from './routes';

/**
 * Adds the "Attendance" tab to the member profile (order 60, reserved in
 * members/builtInTabs.ts). Called once from index.ts; returns the unregister function.
 */
export function registerAttendanceTab(): () => void {
  return registerMemberProfileTab({
    id: 'attendance',
    label: 'Attendance',
    order: 60,
    roles: ATTENDANCE_ROLES,
    component: lazy(() => import('./components/MemberAttendanceTab')),
  });
}
