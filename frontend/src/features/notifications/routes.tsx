import type { FeatureModule } from '@/lib/router';

import { NOTIFICATIONS_PATHS } from './paths';

// The bell (exported from index.ts) is the entry point, so there are no nav
// items. The shells' own guards limit each page to staff or members.
const page = () => import('./pages/NotificationsPage');

export const routes: FeatureModule['routes'] = {
  staff: [{ path: NOTIFICATIONS_PATHS.staff, page }],
  portal: [{ path: NOTIFICATIONS_PATHS.portal, page }],
};

export const nav: FeatureModule['nav'] = {};
