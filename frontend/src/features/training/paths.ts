import { generatePath } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

const BASE = ROUTES.app.trainers;

/** Training's own URLs, built under ROUTES.app.trainers. */
export const TRAINING_PATHS = {
  trainers: BASE,
  /** Route pattern of a trainer profile. */
  profilePattern: `${BASE}/:trainerId`,
  /** The signed-in trainer's own profile. */
  myProfile: `${BASE}/me`,
  profile: (trainerId: UUID) => generatePath(`${BASE}/:trainerId`, { trainerId }),
} as const;
