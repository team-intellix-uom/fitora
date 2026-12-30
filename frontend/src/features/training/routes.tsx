import { Dumbbell, IdCard, UserCog } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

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
