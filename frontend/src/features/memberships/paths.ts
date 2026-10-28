import { ROUTES } from '@/app/router/routes';
import type { UUID } from '@/lib/api/types';

const BASE = ROUTES.app.memberships;

/** Memberships' own URLs, built under ROUTES.app.memberships. */
export const MEMBERSHIPS_PATHS = {
  root: BASE,
  plans: `${BASE}/plans`,
  sell: `${BASE}/sell`,
  expiring: `${BASE}/expiring`,
  /** The sell page, optionally with the member already chosen. */
  sellFor: (memberId?: UUID) =>
    memberId ? `${BASE}/sell?memberId=${encodeURIComponent(memberId)}` : `${BASE}/sell`,
} as const;
