import { CalendarDays, History, House, IdCard, User } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { FeatureModule } from '@/lib/router';

export const routes: FeatureModule['routes'] = {
  portal: [
    {
      path: ROUTES.portal.home,
      page: () => import('./pages/PortalHomePage'),
    },
    {
      path: ROUTES.portal.classes,
      page: () => import('./pages/PortalClassesPage'),
    },
    {
      path: ROUTES.portal.card,
      page: () => import('./pages/PortalCardPage'),
    },
    {
      path: ROUTES.portal.history,
      page: () => import('./pages/PortalHistoryPage'),
    },
    {
      path: ROUTES.portal.profile,
      page: () => import('./pages/PortalProfilePage'),
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  portal: [
    {
      label: 'Home',
      path: ROUTES.portal.home,
      icon: House,
      roles: ['MEMBER'],
      order: 10,
      end: true,
    },
    {
      label: 'Classes',
      path: ROUTES.portal.classes,
      icon: CalendarDays,
      roles: ['MEMBER'],
      order: 20,
    },
    {
      label: 'Card',
      path: ROUTES.portal.card,
      icon: IdCard,
      roles: ['MEMBER'],
      order: 30,
    },
    {
      label: 'History',
      path: ROUTES.portal.history,
      icon: History,
      roles: ['MEMBER'],
      order: 40,
    },
    {
      label: 'Profile',
      path: ROUTES.portal.profile,
      icon: User,
      roles: ['MEMBER'],
      order: 50,
    },
  ],
};
