import { CalendarDays } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

import { CLASS_SETTINGS_ROLES, CLASSES_ROLES } from './access';
import { CLASSES_PATHS } from './paths';

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.classes,
      page: () => import('./pages/ClassesPage'),
      roles: CLASSES_ROLES,
    },
    {
      path: CLASSES_PATHS.session,
      page: () => import('./pages/ClassSessionPage'),
      roles: CLASSES_ROLES,
    },
    {
      path: CLASSES_PATHS.settings,
      page: () => import('./pages/ClassSettingsPage'),
      roles: CLASS_SETTINGS_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Classes',
      path: ROUTES.app.classes,
      icon: CalendarDays,
      roles: CLASSES_ROLES,
      order: 250,
    },
  ],
};
