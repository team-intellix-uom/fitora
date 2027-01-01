import { CalendarClock, Dumbbell, IdCard, Package, UserCog } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule, NavItem } from '@/lib/router';

import { TRAINING_PATHS } from './paths';

// TODO(contracts): confirm the role matrix with the backend authorisation rules
// (docs/api/training.md#roles).
const TRAINER_HOME_ROLES = ['OWNER', 'TRAINER'] as const satisfies readonly Role[];
/** Trainer list: the owner manages, reception reads (e.g. to assign a trainer). */
export const TRAINERS_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
/** A trainer profile; TRAINER only their own (the API answers 403 otherwise). */
const TRAINER_PROFILE_ROLES = [
  'OWNER',
  'RECEPTIONIST',
  'TRAINER',
] as const satisfies readonly Role[];
const MY_PROFILE_ROLES = ['TRAINER'] as const satisfies readonly Role[];
/** PT packages: the owner manages, reception sells, finance reads. */
const PACKAGE_READ_ROLES = ['OWNER', 'RECEPTIONIST', 'FINANCE'] as const satisfies readonly Role[];
const SELL_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
/** PT sessions: booking, rescheduling and cancelling are front-desk work. */
const SESSION_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];

export const routes: FeatureModule['routes'] = {
  staff: [
    {
      path: ROUTES.app.trainer,
      page: () => import('./pages/TrainerHomePage'),
      roles: TRAINER_HOME_ROLES,
    },
    {
      path: ROUTES.app.trainers,
      page: () => import('./pages/TrainersPage'),
      roles: TRAINERS_ROLES,
    },
    {
      path: TRAINING_PATHS.myProfile,
      page: () => import('./pages/TrainerProfilePage'),
      roles: MY_PROFILE_ROLES,
    },
    {
      path: TRAINING_PATHS.packages,
      page: () => import('./pages/PtPackagesPage'),
      roles: PACKAGE_READ_ROLES,
    },
    {
      path: TRAINING_PATHS.sellPackage,
      page: () => import('./pages/SellPtPackagePage'),
      roles: SELL_ROLES,
    },
    {
      path: TRAINING_PATHS.sessions,
      page: () => import('./pages/PtSessionsPage'),
      roles: SESSION_ROLES,
    },
    {
      path: TRAINING_PATHS.profilePattern,
      page: () => import('./pages/TrainerProfilePage'),
      roles: TRAINER_PROFILE_ROLES,
    },
  ],
};

export const nav: FeatureModule['nav'] = {
  staff: [
    {
      label: 'Trainer home',
      path: ROUTES.app.trainer,
      icon: Dumbbell,
      roles: TRAINER_HOME_ROLES,
      order: 40,
    },
    {
      label: 'My trainer profile',
      path: TRAINING_PATHS.myProfile,
      icon: IdCard,
      roles: MY_PROFILE_ROLES,
      order: 41,
    },
    {
      label: 'Trainers',
      path: ROUTES.app.trainers,
      icon: UserCog,
      roles: TRAINERS_ROLES,
      order: 240,
    },
  ],
};

/**
 * Sidebar items for the PT packages and PT sessions pages, not in `nav` yet: router.test.tsx
 * pins the menus (Request to Member 4 in docs/contracts.md, 2026-12-31). Add them to
 * `nav.staff` once that is settled; until then the Trainers page links to both.
 */
export const PT_PACKAGES_NAV_ITEM: NavItem = {
  label: 'PT packages',
  path: TRAINING_PATHS.packages,
  icon: Package,
  roles: PACKAGE_READ_ROLES,
  order: 241,
};

export const PT_SESSIONS_NAV_ITEM: NavItem = {
  label: 'PT sessions',
  path: TRAINING_PATHS.sessions,
  icon: CalendarClock,
  roles: SESSION_ROLES,
  order: 242,
};
