import { ClipboardCheck, ConciergeBell } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const RECEPTION_HOME_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
export const ATTENDANCE_ROLES =['OWNER', 'RECEPTIONIST', 'TRAINER'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.reception,
      page: () => import('./pages/ReceptionHomePage'),
      roles: RECEPTION_HOME_ROLES,
    },
    {
      path: ROUTES.app.attendance,
      page: () => import('./pages/AttendancePage'),
      roles: ATTENDANCE_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Reception',
      path: ROUTES.app.reception,
      icon: ConciergeBell,
      roles: RECEPTION_HOME_ROLES,
      order: 20,
    },
    {
      label: 'Attendance',
      path: ROUTES.app.attendance,
      icon: ClipboardCheck,
      roles: ATTENDANCE_ROLES,
      order: 260,
    },
  ],
};
