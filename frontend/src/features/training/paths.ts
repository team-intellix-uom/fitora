import { generatePath } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

const BASE = ROUTES.app.trainers;
const PACKAGES = `${BASE}/packages`;

/** Training's own URLs, built under ROUTES.app.trainers. */
export const TRAINING_PATHS = {
  trainers: BASE,
  /** Route pattern of a trainer profile. */
  profilePattern: `${BASE}/:trainerId`,
  /** The signed-in trainer's own profile. */
  myProfile: `${BASE}/me`,
  profile: (trainerId: UUID) => generatePath(`${BASE}/:trainerId`, { trainerId }),
  /** Front-desk list of PT sessions (book, reschedule, cancel). */
  sessions: `${BASE}/sessions`,
  /** PT package catalogue (static segments outrank `:trainerId`). */
  packages: PACKAGES,
  sellPackage: `${PACKAGES}/sell`,
  /** The sell page, optionally with the member and/or package already chosen. */
  sellPackageFor: ({ memberId, packageId }: { memberId?: UUID; packageId?: UUID } = {}) => {
    const params = new URLSearchParams();
    if (memberId) params.set('memberId', memberId);
    if (packageId) params.set('packageId', packageId);
    const query = params.toString();
    return query ? `${PACKAGES}/sell?${query}` : `${PACKAGES}/sell`;
  },
} as const;
