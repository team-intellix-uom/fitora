import { ROUTES } from '@/app/router/routes';

const BASE = ROUTES.app.memberships;

/** Memberships' own URLs, built under ROUTES.app.memberships. */
export const MEMBERSHIPS_PATHS = {
  root: BASE,
  plans: `${BASE}/plans`,
  sell: `${BASE}/sell`,
  expiring: `${BASE}/expiring`,
} as const;
