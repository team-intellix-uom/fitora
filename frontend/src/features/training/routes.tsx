import { Dumbbell, UserCog } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import type { Role } from '@/lib/auth';
import type { FeatureModule } from '@/lib/router';

// TODO(contracts): confirm the role matrix with the backend authorisation rules.
const TRAINER_HOME_ROLES = ['OWNER', 'TRAINER'] as const satisfies readonly Role[];
const TRAINERS_ROLES = ['OWNER'] as const satisfies readonly Role[];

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
      label: 'Trainers',
      path: ROUTES.app.trainers,
      icon: UserCog,
      roles: TRAINERS_ROLES,
      order: 240,
    },
  ],
};
