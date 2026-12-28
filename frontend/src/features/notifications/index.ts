/**
 * Public API of the Notifications feature — the ONLY file other code may import from:
 *   import { notificationsFeature } from '@/features/notifications';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const notificationsFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';
export { NotificationBell } from './components/NotificationBell';
export { NOTIFICATIONS_PATHS } from './paths';
